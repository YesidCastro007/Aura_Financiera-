import { useMemo, useRef, useState } from 'react';
import { Button, Card, Empty, Field, Icon, Modal, MoneyInput, Segmented } from '../components/ui';
import { useData } from '../data/store';
import { speak, useSpeech } from '../hooks/useSpeech';
import { useFinance } from '../hooks/useFinance';
import { BUCKET_LABEL, EXPENSE_CATEGORIES, INCOME_CATEGORIES, PAYMENT_METHODS, bucketFor, paymentLabel } from '../lib/categories';
import { budgetAlert, detectHormiga } from '../lib/finance';
import { money, uid } from '../lib/format';
import { parseEntry } from '../lib/parser';
import type { Transaction, TxSource, WishItem } from '../lib/types';

/** Fase 3: registro por voz o texto, confirmación editable y listado con filtros. */

type Draft = Transaction & { _uncertain?: string[]; _foreign?: string | null };

function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const off = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - off).toISOString().slice(0, 16);
}

function TxForm({ draft, set, currency }: { draft: Draft; set: (p: Partial<Draft>) => void; currency: string }) {
  const cats = draft.type === 'ingreso' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const unsure = (k: string) => (draft._uncertain?.includes(k) ? ' unsure' : '');
  return (
    <div className="form">
      <Segmented
        label="Tipo de movimiento"
        value={draft.type}
        onChange={(type) => {
          const category = type === 'ingreso' ? 'Otros ingresos' : 'Otros';
          set({ type, category, bucket: type === 'ingreso' ? null : 'basicos' });
        }}
        options={[
          { value: 'egreso', label: 'Gasto' },
          { value: 'ingreso', label: 'Ingreso' },
        ]}
      />
      <div className={`field${unsure('amount')}`}>
        <label htmlFor="tx-amount">Monto{draft._foreign ? ` (dijiste ${draft._foreign}: confirma el valor en ${currency})` : ''}</label>
        <MoneyInput id="tx-amount" value={draft.amount} onChange={(amount) => set({ amount })} currency={currency} autoFocus={draft._uncertain?.includes('amount')} />
      </div>
      <div className="grid-2">
        <div className={`field${unsure('category')}`}>
          <label htmlFor="tx-cat">Categoría</label>
          <select id="tx-cat" value={draft.category} onChange={(e) => set({ category: e.target.value, bucket: draft.type === 'ingreso' ? null : bucketFor(e.target.value) })}>
            {cats.map((c) => (
              <option key={c.name}>{c.name}</option>
            ))}
          </select>
        </div>
        <div className={`field${unsure('payment_method')}`}>
          <label htmlFor="tx-pay">Método de pago</label>
          <select id="tx-pay" value={draft.payment_method} onChange={(e) => set({ payment_method: e.target.value as Transaction['payment_method'] })}>
            {PAYMENT_METHODS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <Field label="Descripción">{(id) => <input id={id} value={draft.description ?? ''} onChange={(e) => set({ description: e.target.value })} maxLength={280} />}</Field>
      <Field label="Fecha y hora">{(id) => <input id={id} type="datetime-local" value={toLocalInput(draft.occurred_at)} onChange={(e) => e.target.value && set({ occurred_at: new Date(e.target.value).toISOString() })} />}</Field>
      {draft.type === 'egreso' && draft.bucket && <p className="hint">Cuenta en el bloque: {BUCKET_LABEL[draft.bucket]}</p>}
    </div>
  );
}

export function Register() {
  const { data, profile, upsert, remove } = useData();
  const { budget } = useFinance();
  const cur = profile.currency;
  const [text, setText] = useState('');
  const [voiceMode, setVoiceMode] = useState(() => localStorage.getItem('aura:voiceMode') === '1');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; alert?: string | null } | null>(null);
  const [q, setQ] = useState('');
  const [type, setType] = useState<'todos' | 'egreso' | 'ingreso'>('todos');
  const [cat, setCat] = useState('');
  const [range, setRange] = useState<'mes' | 'anterior' | 'todo'>('mes');
  const inputRef = useRef<HTMLInputElement>(null);

  const interpret = (input: string, source: TxSource) => {
    if (!input.trim()) return;
    const p = parseEntry(input);
    setFeedback(null);
    setDraft({
      id: uid(),
      occurred_at: new Date().toISOString(),
      type: p.type,
      amount: p.amount ?? 0,
      category: p.category,
      bucket: p.bucket,
      payment_method: p.payment_method,
      description: p.description,
      source,
      raw_input: input.slice(0, 500),
      is_hormiga: false,
      _uncertain: p.uncertain,
      _foreign: p.foreignCurrency,
    });
    setText('');
    if (source === 'voz' && voiceMode && p.amount) {
      speak(`${p.type === 'ingreso' ? 'Ingreso' : 'Gasto'} de ${money(p.amount, cur)} en ${p.category}. ¿Lo guardo?`);
    }
  };

  const newManual = () => {
    setFeedback(null);
    setDraft({
      id: uid(),
      occurred_at: new Date().toISOString(),
      type: 'egreso',
      amount: 0,
      category: 'Otros',
      bucket: 'basicos',
      payment_method: 'efectivo',
      description: '',
      source: 'manual',
      raw_input: null,
      is_hormiga: false,
      _uncertain: ['amount'],
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const speech = useSpeech((t) => interpret(t, 'voz'));

  const save = (tx: Draft, fromEdit = false) => {
    if (!(tx.amount > 0)) return setFeedback({ text: 'Falta el monto. Escríbelo para poder guardar.' });
    const { _uncertain, _foreign, ...clean } = tx;
    void _uncertain;
    void _foreign;
    const history = data.transactions.filter((t) => t.id !== tx.id);
    const row: Transaction = {
      ...clean,
      bucket: clean.type === 'ingreso' ? null : clean.bucket,
      is_hormiga: detectHormiga(clean, history, profile.hormiga_threshold),
    };
    const alert = fromEdit ? null : budgetAlert(budget, row);
    upsert('transactions', row);
    const msg = `${row.type === 'ingreso' ? 'Ingreso' : 'Gasto'} de ${money(row.amount, cur)} guardado en ${row.category}${row.type === 'egreso' ? `, pagado con ${paymentLabel(row.payment_method).toLowerCase()}` : ''}.`;
    const hormiga = row.is_hormiga ? 'Ojo: esto parece un gasto hormiga.' : null;
    const extra = [alert, hormiga].filter(Boolean).join(' ') || null;
    setFeedback({ text: msg, alert: extra });
    if (voiceMode && !fromEdit) speak(`Listo, ${money(row.amount, cur)} en ${row.category}. ${extra ?? ''}`);
    setDraft(null);
    setEditing(null);
  };

  const pause48 = (tx: Draft) => {
    const item: WishItem = {
      id: uid(),
      item: tx.description || tx.category,
      amount: tx.amount,
      reason: tx.raw_input,
      status: 'en_espera',
      release_at: new Date(Date.now() + 48 * 3600_000).toISOString(),
      decided_at: null,
    };
    upsert('wishlist_48h', item);
    setDraft(null);
    setFeedback({ text: `En pausa 48 horas: ${item.item}. Si en dos días aún lo quieres, cómpralo sin culpa.` });
  };

  const filtered = useMemo(() => {
    const now = new Date();
    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const needle = q.trim().toLowerCase();
    return data.transactions
      .filter((t) => (type === 'todos' ? true : t.type === type))
      .filter((t) => (cat ? t.category === cat : true))
      .filter((t) => {
        if (range === 'todo') return true;
        const d = new Date(t.occurred_at);
        const ref = range === 'mes' ? now : prev;
        return d.getFullYear() === ref.getFullYear() && d.getMonth() === ref.getMonth();
      })
      .filter((t) => (needle ? `${t.description ?? ''} ${t.category} ${t.payment_method}`.toLowerCase().includes(needle) : true))
      .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));
  }, [data.transactions, q, type, cat, range]);

  const totals = useMemo(
    () => ({
      in: filtered.filter((t) => t.type === 'ingreso').reduce((a, t) => a + t.amount, 0),
      out: filtered.filter((t) => t.type === 'egreso').reduce((a, t) => a + t.amount, 0),
    }),
    [filtered],
  );

  const groups = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    filtered.forEach((t) => {
      const key = new Date(t.occurred_at).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });
      map.set(key, [...(map.get(key) ?? []), t]);
    });
    return [...map.entries()];
  }, [filtered]);

  const suggestPause = draft && draft.type === 'egreso' && draft.bucket === 'ocio' && draft.amount >= profile.hormiga_threshold * 4;

  return (
    <div className="view">
      <header className="view-head">
        <p className="eyebrow">Registro rápido</p>
        <h1>¿Qué moviste hoy?</h1>
      </header>

      <Card className="capture">
        <form
          className="capture-row"
          onSubmit={(e) => {
            e.preventDefault();
            interpret(text, 'texto');
          }}
        >
          <button
            type="button"
            className={`mic ${speech.listening ? 'on' : ''}`}
            onClick={() => (speech.listening ? speech.stop() : speech.start())}
            aria-label={speech.listening ? 'Detener grabación' : 'Dictar por voz'}
            aria-pressed={speech.listening}
          >
            <Icon name={speech.listening ? 'stop' : 'mic'} size={26} />
          </button>
          <input
            ref={inputRef}
            className="capture-input"
            value={speech.listening ? speech.interim : text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Gasté 15 mil en un almuerzo de trabajo con Nequi"
            enterKeyHint="send"
            aria-label="Describe el movimiento"
            readOnly={speech.listening}
          />
          <Button type="submit" disabled={!text.trim()}>
            Interpretar
          </Button>
        </form>
        <div className="capture-meta">
          <label className="check">
            <input
              type="checkbox"
              checked={voiceMode}
              onChange={(e) => {
                setVoiceMode(e.target.checked);
                localStorage.setItem('aura:voiceMode', e.target.checked ? '1' : '0');
              }}
            />
            Modo voz: Aura responde hablando
          </label>
          {speech.listening && <span className="rec-dot">Escuchando…</span>}
          {!speech.supported && <span className="muted small">Tu navegador no trae dictado: usa el micrófono del teclado.</span>}
        </div>
        {speech.error && <p className="form-error">{speech.error}</p>}
        {feedback && (
          <div className={`feedback ${feedback.alert ? 'feedback-warn' : ''}`} role="status">
            <Icon name={feedback.alert ? 'alert' : 'check'} size={18} />
            <div>
              <p>{feedback.text}</p>
              {feedback.alert && <p className="feedback-alert">{feedback.alert}</p>}
            </div>
          </div>
        )}
      </Card>

      {draft && (
        <Card eyebrow="Confirma o corrige" title="Esto entendí" className="confirm">
          <TxForm draft={draft} set={(p) => setDraft((d) => (d ? { ...d, ...p } : d))} currency={cur} />
          <div className="actions">
            <Button variant="ghost" onClick={() => setDraft(null)}>
              Descartar
            </Button>
            {suggestPause && (
              <Button variant="secondary" onClick={() => pause48(draft)}>
                <Icon name="clock" size={16} /> Esperar 48 h
              </Button>
            )}
            <Button onClick={() => save(draft)}>Guardar</Button>
          </div>
        </Card>
      )}

      <Card eyebrow="Movimientos" title="Historial" action={<Button variant="secondary" size="sm" onClick={newManual}><Icon name="plus" size={16} /> Manual</Button>}>
        <div className="filters">
          <div className="search">
            <Icon name="search" size={16} />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar" aria-label="Buscar movimientos" />
          </div>
          <select value={range} onChange={(e) => setRange(e.target.value as typeof range)} aria-label="Periodo">
            <option value="mes">Este mes</option>
            <option value="anterior">Mes anterior</option>
            <option value="todo">Todo</option>
          </select>
          <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Categoría">
            <option value="">Todas las categorías</option>
            {[...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES].map((c) => (
              <option key={c.name}>{c.name}</option>
            ))}
          </select>
          <Segmented
            label="Tipo"
            value={type}
            onChange={setType}
            options={[
              { value: 'todos', label: 'Todos' },
              { value: 'egreso', label: 'Gastos' },
              { value: 'ingreso', label: 'Ingresos' },
            ]}
          />
        </div>
        <div className="totals">
          <span>
            Entradas <b className="tone-pos">{money(totals.in, cur)}</b>
          </span>
          <span>
            Salidas <b>{money(totals.out, cur)}</b>
          </span>
          <span>
            Balance <b className={totals.in - totals.out < 0 ? 'tone-neg' : ''}>{money(totals.in - totals.out, cur)}</b>
          </span>
        </div>

        {groups.length === 0 ? (
          <Empty title="Sin movimientos en este filtro">Dicta o escribe tu primer gasto arriba. Ejemplo: “pagué 8 mil de tinto y pan en efectivo”.</Empty>
        ) : (
          groups.map(([day, list]) => (
            <div key={day} className="day">
              <p className="day-label">{day}</p>
              <ul className="rows">
                {list.map((t) => (
                  <li key={t.id}>
                    <button type="button" className="row" onClick={() => setEditing({ ...t })}>
                      <span className="row-main">
                        {t.description || t.category}
                        <small>
                          {t.category} · {paymentLabel(t.payment_method)}
                          {t.source === 'voz' ? ' · voz' : ''}
                          {t.is_hormiga && <em className="tag-hormiga">hormiga</em>}
                        </small>
                      </span>
                      <span className={`row-num ${t.type === 'ingreso' ? 'tone-pos' : ''}`}>
                        {t.type === 'ingreso' ? '+' : '−'}
                        {money(t.amount, cur)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </Card>

      <Modal
        open={editing !== null}
        title="Editar movimiento"
        onClose={() => setEditing(null)}
        footer={
          editing && (
            <>
              <Button
                variant="danger"
                onClick={() => {
                  remove('transactions', editing.id);
                  setEditing(null);
                }}
              >
                <Icon name="trash" size={16} /> Eliminar
              </Button>
              <span className="spacer" />
              <Button variant="ghost" onClick={() => setEditing(null)}>
                Cancelar
              </Button>
              <Button onClick={() => save({ ...editing, source: editing.source }, true)}>Guardar</Button>
            </>
          )
        }
      >
        {editing && <TxForm draft={editing} set={(p) => setEditing((d) => (d ? { ...d, ...p } : d))} currency={cur} />}
      </Modal>
    </div>
  );
}
