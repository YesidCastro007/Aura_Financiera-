import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { db } from '../lib/supabase';
import { DEFAULT_PROFILE, TABLES, type Profile, type TableName, type Tables } from '../lib/types';
import { backoffDelay, OfflineQueue, type QueuedOp } from './offlineQueue';

/**
 * Capa de datos de la app.
 * - Lee todas las tablas del usuario desde Supabase (RLS filtra por usuario).
 * - Guarda una copia local para abrir la app sin conexión.
 * - Las escrituras son optimistas: se aplican en pantalla, se encolan y se
 *   sincronizan; si fallan por red se reintentan solas.
 */

type Collections = { [K in TableName]: Tables[K][] };
type SyncState = 'idle' | 'syncing' | 'offline' | 'error';

interface DataContextValue {
  profile: Profile;
  data: Collections;
  loading: boolean;
  loadError: string | null;
  sync: SyncState;
  pending: number;
  online: boolean;
  notice: string | null;
  clearNotice: () => void;
  reload: () => Promise<void>;
  upsert: <K extends TableName>(table: K, row: Tables[K]) => void;
  remove: (table: TableName, id: string) => void;
  updateProfile: (patch: Partial<Profile>) => void;
}

const DataContext = createContext<DataContextValue | null>(null);

const EMPTY: Collections = {
  income_sources: [],
  budget_items: [],
  debts: [],
  assets: [],
  transactions: [],
  goals: [],
  roadmap_milestones: [],
  wishlist_48h: [],
};

// Columnas numéricas: se normalizan por si PostgREST devuelve numeric como texto.
const NUMERIC = new Set([
  'amount', 'balance', 'rate', 'min_payment', 'value', 'target_amount', 'current_amount',
  'pct_basicos', 'pct_ahorro_deuda', 'pct_ocio', 'extra_debt_payment', 'hormiga_threshold',
  'emergency_months_target', 'month', 'sort_order', 'risk_level',
]);

function normalizeRow<T>(row: Record<string, unknown>): T {
  const out: Record<string, unknown> = { ...row };
  for (const k of Object.keys(out)) if (NUMERIC.has(k) && out[k] !== null && out[k] !== undefined) out[k] = Number(out[k]);
  return out as T;
}

const ORDER: Partial<Record<TableName, { column: string; ascending: boolean }>> = {
  transactions: { column: 'occurred_at', ascending: false },
  roadmap_milestones: { column: 'month', ascending: true },
  wishlist_48h: { column: 'release_at', ascending: true },
};

function applyOps(base: Collections, profile: Profile, ops: QueuedOp[]): { data: Collections; profile: Profile } {
  const data = { ...base };
  let p = profile;
  for (const op of ops) {
    if (op.table === 'profiles') {
      if (op.kind === 'upsert') p = { ...p, ...(op.row as Partial<Profile>) };
      continue;
    }
    const t = op.table;
    const list = data[t] as { id: string }[];
    if (op.kind === 'delete') {
      (data as Record<string, unknown>)[t] = list.filter((r) => r.id !== op.id);
    } else {
      const row = op.row as { id: string };
      const exists = list.some((r) => r.id === row.id);
      (data as Record<string, unknown>)[t] = exists ? list.map((r) => (r.id === row.id ? { ...r, ...row } : r)) : [row, ...list];
    }
  }
  return { data, profile: p };
}

export function DataProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const cacheKey = `aura:cache:${userId}`;
  const queue = useMemo(() => new OfflineQueue(userId), [userId]);

  const cached = useMemo(() => {
    try {
      const raw = localStorage.getItem(cacheKey);
      return raw ? (JSON.parse(raw) as { data: Collections; profile: Profile }) : null;
    } catch {
      return null;
    }
  }, [cacheKey]);

  const [data, setData] = useState<Collections>(cached?.data ?? EMPTY);
  const [profile, setProfile] = useState<Profile>(cached?.profile ?? { id: userId, ...DEFAULT_PROFILE });
  const [loading, setLoading] = useState(!cached);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sync, setSync] = useState<SyncState>('idle');
  const [pending, setPending] = useState(queue.size());
  const [online, setOnline] = useState(navigator.onLine);
  const [notice, setNotice] = useState<string | null>(null);
  const retryTimer = useRef<number | undefined>(undefined);

  // Persistir copia local para uso offline
  useEffect(() => {
    if (!loading) localStorage.setItem(cacheKey, JSON.stringify({ data, profile }));
  }, [data, profile, loading, cacheKey]);

  const flush = useCallback(async () => {
    window.clearTimeout(retryTimer.current);
    if (!navigator.onLine) {
      setSync('offline');
      setPending(queue.size());
      return;
    }
    if (queue.size() === 0) return;
    setSync('syncing');
    const res = await queue.flush();
    setPending(res.remaining);
    if (res.rejected.length) {
      setNotice(`No se pudo guardar un cambio: ${res.rejected[0].message}`);
      void reloadRef.current?.();
    }
    if (res.remaining > 0) {
      const attempts = queue.all()[0]?.attempts ?? 1;
      setSync(navigator.onLine ? 'error' : 'offline');
      retryTimer.current = window.setTimeout(() => void flush(), backoffDelay(attempts));
    } else {
      setSync('idle');
    }
  }, [queue]);

  const reload = useCallback(async () => {
    setLoadError(null);
    try {
      const client = db();
      const [profileRes, ...tableRes] = await Promise.all([
        client.from('profiles').select('*').eq('id', userId).maybeSingle(),
        ...TABLES.map((t) => {
          const order = ORDER[t] ?? { column: 'created_at', ascending: true };
          return client.from(t).select('*').order(order.column, { ascending: order.ascending }).limit(2000);
        }),
      ]);
      const firstError = [profileRes, ...tableRes].find((r) => r.error)?.error;
      if (firstError) throw new Error(firstError.message);

      const fresh = { ...EMPTY };
      TABLES.forEach((t, i) => {
        (fresh as Record<string, unknown>)[t] = (tableRes[i].data ?? []).map((r) => normalizeRow(r as Record<string, unknown>));
      });
      let p: Profile = profileRes.data
        ? normalizeRow<Profile>(profileRes.data as Record<string, unknown>)
        : { id: userId, ...DEFAULT_PROFILE };
      if (!profileRes.data) queue.push({ table: 'profiles', kind: 'upsert', row: { ...p } });
      // Reaplica cambios locales que aún no se han sincronizado
      const merged = applyOps(fresh, p, queue.all());
      p = merged.profile;
      setData(merged.data);
      setProfile(p);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setLoadError(navigator.onLine ? msg : 'Sin conexión: mostrando tu última copia guardada.');
    } finally {
      setLoading(false);
    }
    void flush();
  }, [userId, queue, flush]);

  const reloadRef = useRef(reload);
  reloadRef.current = reload;

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    const up = () => {
      setOnline(true);
      void flush();
    };
    const down = () => {
      setOnline(false);
      setSync('offline');
    };
    const visible = () => document.visibilityState === 'visible' && void flush();
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    document.addEventListener('visibilitychange', visible);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
      document.removeEventListener('visibilitychange', visible);
      window.clearTimeout(retryTimer.current);
    };
  }, [flush]);

  const upsert = useCallback(
    <K extends TableName>(table: K, row: Tables[K]) => {
      setData((prev) => applyOps(prev, profile, [{ opId: '', table, kind: 'upsert', row: row as never, attempts: 0 }]).data);
      queue.push({ table, kind: 'upsert', row: row as unknown as Record<string, unknown> });
      setPending(queue.size());
      void flush();
    },
    [queue, flush, profile],
  );

  const remove = useCallback(
    (table: TableName, id: string) => {
      setData((prev) => applyOps(prev, profile, [{ opId: '', table, kind: 'delete', id, attempts: 0 }]).data);
      queue.push({ table, kind: 'delete', id });
      setPending(queue.size());
      void flush();
    },
    [queue, flush, profile],
  );

  const profileRef = useRef(profile);
  profileRef.current = profile;

  const updateProfile = useCallback(
    (patch: Partial<Profile>) => {
      const next = { ...profileRef.current, ...patch, id: userId };
      profileRef.current = next;
      setProfile(next);
      queue.push({ table: 'profiles', kind: 'upsert', row: { ...next } });
      setPending(queue.size());
      void flush();
    },
    [queue, flush, userId],
  );

  const value: DataContextValue = {
    profile,
    data,
    loading,
    loadError,
    sync,
    pending,
    online,
    notice,
    clearNotice: () => setNotice(null),
    reload,
    upsert,
    remove,
    updateProfile,
  };
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData debe usarse dentro de <DataProvider>');
  return ctx;
}
