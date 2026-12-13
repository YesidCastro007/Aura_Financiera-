import { db } from '../lib/supabase';
import type { TableName } from '../lib/types';

/**
 * Cola local de escrituras. Toda mutación se guarda primero aquí (localStorage)
 * y luego se sincroniza con Supabase. Si el celular pierde señal, las
 * operaciones esperan y se reintentan al volver la conexión, con backoff.
 * Los ids los genera el cliente, así un reintento (upsert) nunca duplica filas.
 */
export type QueueTable = TableName | 'profiles';

export type NewOp =
  | { table: QueueTable; kind: 'upsert'; row: Record<string, unknown> }
  | { table: QueueTable; kind: 'delete'; id: string };

export type QueuedOp = NewOp & { opId: string; attempts: number };

export interface FlushResult {
  synced: number;
  remaining: number;
  rejected: { op: QueuedOp; message: string }[];
}

const STRIP = new Set(['user_id', 'created_at', 'updated_at']);

export class OfflineQueue {
  private key: string;
  private flushing: Promise<FlushResult> | null = null;

  constructor(userId: string) {
    this.key = `aura:queue:${userId}`;
  }

  all(): QueuedOp[] {
    try {
      return JSON.parse(localStorage.getItem(this.key) ?? '[]') as QueuedOp[];
    } catch {
      return [];
    }
  }

  private save(ops: QueuedOp[]) {
    localStorage.setItem(this.key, JSON.stringify(ops));
  }

  push(op: NewOp) {
    const ops = this.all();
    const full = { ...op, opId: crypto.randomUUID(), attempts: 0 } as QueuedOp;
    // Compacta: una nueva escritura sobre la misma fila reemplaza la anterior pendiente.
    const rowId = full.kind === 'upsert' ? String(full.row.id) : full.id;
    const filtered = ops.filter((o) => !(o.table === full.table && (o.kind === 'upsert' ? String(o.row.id) : o.id) === rowId));
    filtered.push(full);
    this.save(filtered);
  }

  size(): number {
    return this.all().length;
  }

  /** Envía las operaciones en orden. Se detiene ante errores de red. */
  flush(): Promise<FlushResult> {
    if (this.flushing) return this.flushing;
    this.flushing = this.doFlush().finally(() => {
      this.flushing = null;
    });
    return this.flushing;
  }

  private async doFlush(): Promise<FlushResult> {
    const result: FlushResult = { synced: 0, remaining: 0, rejected: [] };
    let ops = this.all();
    while (ops.length) {
      const op = ops[0];
      try {
        const error = await this.send(op);
        if (error) {
          if (isTransient(error)) throw new Error(error.message);
          // Error permanente (validación, permisos): se descarta para no bloquear la cola.
          result.rejected.push({ op, message: error.message });
        } else {
          result.synced++;
        }
        ops = this.all().filter((o) => o.opId !== op.opId);
        this.save(ops);
      } catch {
        ops = this.all().map((o) => (o.opId === op.opId ? { ...o, attempts: o.attempts + 1 } : o));
        this.save(ops);
        break;
      }
    }
    result.remaining = this.all().length;
    return result;
  }

  private async send(op: QueuedOp): Promise<{ message: string; code?: string; status?: number } | null> {
    const client = db();
    if (op.kind === 'delete') {
      const { error, status } = await client.from(op.table).delete().eq('id', op.id);
      return error ? { message: error.message, code: error.code, status } : null;
    }
    const row = Object.fromEntries(Object.entries(op.row).filter(([k]) => !STRIP.has(k)));
    const { error, status } = await client.from(op.table).upsert(row, { onConflict: 'id' });
    return error ? { message: error.message, code: error.code, status } : null;
  }
}

function isTransient(e: { message: string; code?: string; status?: number }): boolean {
  if (!e.status || e.status === 0) return true; // sin respuesta: red caída
  if (e.status >= 500 || e.status === 408 || e.status === 429) return true;
  if (e.status === 401) return true; // sesión por refrescar
  return /fetch|network|timeout/i.test(e.message);
}

/** Espera exponencial para reintentos: 2s, 4s, 8s… hasta 60s. */
export function backoffDelay(attempt: number): number {
  return Math.min(60_000, 2_000 * 2 ** Math.max(0, attempt));
}
