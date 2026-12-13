import { useEffect, useMemo, useState } from 'react';
import { LineChart } from '../components/charts';
import { GoalsEditor } from '../components/editors';
import { Button, Card, Empty, Field, Icon, MoneyInput, NumberInput, Segmented, Stat } from '../components/ui';
import { useData } from '../data/store';
import { useFinance } from '../hooks/useFinance';
import { resourcesFor } from '../lib/advisor';
import { compound, compoundSeries, PHASE_LABEL, PHASE_MONTHS, planMonth, realRate, riskLadder } from '../lib/finance';
import { money, uid } from '../lib/format';
import type { Milestone, Phase, WishItem } from '../lib/types';

/** Fase 2 (inversión) + hoja de ruta de 12 meses + regla de 48 h + recursos. */

const LADDER = [
  { level: 1, name: 'Seguridad y liquidez', examples: 'Cuentas remuneradas, CDT, deuda pública (TES, Tesoros, Cetes).', cap: 'Base del portafolio' },
  { level: 2, name: 'Crecimiento moderado', examples: 'Fondos indexados (S&P 500, MSCI World), inmuebles o REITs.', cap: 'Núcleo de largo plazo' },
  { level: 3, name: 'Alto crecimiento / riesgo', examples: 'Acciones individuales, capital privado, activos alternativos.', cap: 'Tope 5–10%' },
] as const;

function useNow(ms = 30_000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(t);
  }, [ms]);
  return now;
}

export function Plan() {
  const { profile, data, upsert, remove } = useData();
  const { stage } = useFinance();
  const cur = profile.currency;
  const now = useNow();

  // ---- Simulador de interés compuesto ----
  const [P, setP] = useState(1_000_000);
  const [monthly, setMonthly] = useState(300_000);
  const [rate, setRate] = useState(10);
  const [n, setN] = useState<'1' | '4' | '12'>('12');
  const [years, setYears] = useState(15);
  const [inflation, setInflation] = useState(5);
  const series = useMemo(() => compoundSeries(P, monthly, rate, Number(n), years), [P, monthly, rate, n, years]);
  const final = series[series.length - 1];
  const onlyP = compound(P, rate, Number(n), years);

  // ---- Escalera de riesgo ----
  const ladder = riskLadder(data.assets);

  // ---- Regla de 48 h ----
  const [wish, setWish] = useState({ item: '', amount: 0 });
  const waiting = data.wishlist_48h.filter((w) => w.status === 'en_espera');
  const decided = data.wishlist_48h.filter((w) => w.status !== 'en_espera').slice(-5).reverse();
  const savedByRule = data.wishlist_48h.filter((w) => w.status === 'descartado').reduce((a, w) => a + w.amount, 0);
  const addWish = () => {
    if (!wish.item.trim()) return;
    const row: WishItem = { id: uid(), item: wish.item.trim(), amount: wish.amount, reason: null, status: 'en_espera', release_at: new Date(Date.now() + 48 * 3600_000).toISOString(), decided_at: null };
    upsert('wishlist_48h', row);
    setWish({ item: '', amount: 0 });
  };
  const decide = (w: WishItem, status: WishItem['status']) => upsert('wishlist_48h', { ...w, status, decided_at: new Date().toISOString() });

  // ---- Hoja de ruta ----
  const month = planMonth(profile.plan_start_date);
  const byMonth = useMemo(() => {
    const m = new Map<number, Milestone[]>();
    [...data.roadmap_milestones].sort((a, b) => a.month - b.month || a.sort_order - b.sort_order).forEach((x) => m.set(x.month, [...(m.get(x.month) ?? []), x]));
    return m;
  }, [data.roadmap_milestones]);
  const doneCount = data.roadmap_milestones.filter((x) => x.done).length;
  const phases: Phase[] = ['diagnostico', 'deudas', 'fondo', 'inversion'];
  const phaseOf = (m: number): Phase => (m <= 2 ? 'diagnostico' : m <= 6 ? 'deudas' : m <= 9 ? 'fondo' : 'inversion');
  const [newMilestone, setNewMilestone] = useState('');

  return (
    <div className="view">
      <header className="view-head">
        <p className="eyebrow">Inversión y hoja de ruta</p>
        <h1>Tu plan a 12 meses</h1>
      </header>

      <Card eyebrow={`Mes ${month} de 12 · ${doneCount}/${data.roadmap_milestones.length} hitos`} title="Hoja de ruta operativa">
        {data.roadmap_milestones.length === 0 ? (
          <Empty title="Sin hitos todavía">El script SQL siembra la hoja de ruta al crear tu cuenta. Puedes agregar hitos propios abajo.</Empty>
        ) : (
          <div className="roadmap">
            {phases.map((ph) => (
              <section key={ph} className={`rm-phase ${ph === phaseOf(month) ? 'current' : ''}`}>
                <header>
                  <p className="eyebrow">{PHASE_MONTHS[ph]}</p>
                  <h3>{PHASE_LABEL[ph]}</h3>
                </header>
                <ul>
                  {[...byMonth.entries()]
                    .filter(([m]) => phaseOf(m) === ph)
                    .flatMap(([m, list]) =>
                      list.map((x) => (
                        <li key={x.id} className={x.done ? 'done' : ''}>
                          <label className="check">
                            <input type="checkbox" checked={x.done} onChange={(e) => upsert('roadmap_milestones', { ...x, done: e.target.checked, done_at: e.target.checked ? new Date().toISOString() : null })} />
                            <span>
                              <small>Mes {m}</small> {x.title}
                            </span>
                          </label>
                        </li>
                      )),
                    )}
                </ul>
              </section>
            ))}
          </div>
        )}
        <form
          className="inline-add"
          onSubmit={(e) => {
            e.preventDefault();
            if (!newMilestone.trim()) return;
            upsert('roadmap_milestones', { id: uid(), month, phase: phaseOf(month), title: newMilestone.trim(), done: false, done_at: null, sort_order: 99 });
            setNewMilestone('');
          }}
        >
          <input value={newMilestone} onChange={(e) => setNewMilestone(e.target.value)} placeholder={`Agregar hito al mes ${month}`} aria-label="Nuevo hito" />
          <Button type="submit" variant="secondary" size="sm" disabled={!newMilestone.trim()}>
            <Icon name="plus" size={16} /> Agregar
          </Button>
        </form>
      </Card>

      <Card eyebrow="Simulador" title="Interés compuesto">
        <p className="formula">
          A = P (1 + r/n)<sup>nt</sup> <span className="muted">+ aportes mensuales</span>
        </p>
        <div className="sim-grid">
          <Field label="Capital inicial (P)">{(id) => <MoneyInput id={id} value={P} onChange={setP} currency={cur} />}</Field>
          <Field label="Aporte mensual">{(id) => <MoneyInput id={id} value={monthly} onChange={setMonthly} currency={cur} />}</Field>
          <Field label="Tasa anual (r)">{(id) => <NumberInput id={id} value={rate} onChange={setRate} step={0.5} suffix="%" />}</Field>
          <Field label={`Años (t): ${years}`}>{(id) => <input id={id} type="range" min={1} max={40} value={years} onChange={(e) => setYears(Number(e.target.value))} />}</Field>
          <div className="field">
            <span className="label">Capitalización (n)</span>
            <Segmented label="Capitalización" value={n} onChange={setN} options={[{ value: '1', label: 'Anual' }, { value: '4', label: 'Trimestral' }, { value: '12', label: 'Mensual' }]} />
          </div>
          <Field label="Inflación esperada">{(id) => <NumberInput id={id} value={inflation} onChange={setInflation} step={0.5} suffix="%" />}</Field>
        </div>
        <div className="kpis kpis-3">
          <Stat label={`Valor en ${years} años`} value={money(final.value, cur)} tone="pos" />
          <Stat label="Tú aportaste" value={money(final.contributed, cur)} sub={`Intereses: ${money(final.value - final.contributed, cur)}`} />
          <Stat label="Tasa real" value={`${realRate(rate, inflation).toFixed(1)}%`} sub={`Solo con P: ${money(onlyP, cur, true)}`} tone={realRate(rate, inflation) < 0 ? 'neg' : undefined} />
        </div>
        <LineChart
          currency={cur}
          xTitle="Año"
          xLabels={series.map((p) => String(p.year))}
          series={[
            { name: 'Valor con interés', values: series.map((p) => p.value), tone: 'accent' },
            { name: 'Capital aportado', values: series.map((p) => p.contributed), tone: 'muted', dashed: true },
          ]}
        />
        <p className="hint">El tiempo hace el trabajo pesado: prueba subir los años antes que la tasa.</p>
      </Card>

      <Card eyebrow="Mapeo de inversión" title="Escalera de riesgo">
        <div className="ladder">
          {LADDER.map((l) => {
            const cur3 = ladder.levels[l.level - 1];
            return (
              <div key={l.level} className={`rung rung-${l.level}`}>
                <span className="rung-n">{l.level}</span>
                <div>
                  <p className="rung-name">
                    {l.name} <small>{l.cap}</small>
                  </p>
                  <p className="muted small">{l.examples}</p>
                </div>
                <div className="rung-val">
                  <b>{money(cur3.value, cur, true)}</b>
                  <small>{cur3.pct.toFixed(0)}%</small>
                </div>
              </div>
            );
          })}
        </div>
        {ladder.total === 0 && <p className="hint">Asigna un nivel de riesgo a tus activos (en Inicio → Activos) para ver tu distribución.</p>}
        {ladder.level3Warning && (
          <p className="feedback feedback-warn">
            <Icon name="alert" size={18} /> El nivel 3 supera el 10% de tu portafolio. Considera rebalancear hacia los niveles 1 y 2.
          </p>
        )}
      </Card>

      <Card eyebrow="Hábitos" title="Regla de las 48 horas" action={savedByRule > 0 ? <span className="tone-pos small">Evitaste {money(savedByRule, cur)}</span> : undefined}>
        <p className="muted">¿Quieres comprar algo que no es esencial? Déjalo aquí 48 horas. Si después aún lo quieres, cómpralo sin culpa.</p>
        <form
          className="wish-form"
          onSubmit={(e) => {
            e.preventDefault();
            addWish();
          }}
        >
          <input value={wish.item} onChange={(e) => setWish((w) => ({ ...w, item: e.target.value }))} placeholder="Tenis nuevos, audífonos…" aria-label="Qué quieres comprar" />
          <MoneyInput value={wish.amount} onChange={(amount) => setWish((w) => ({ ...w, amount }))} currency={cur} />
          <Button type="submit" disabled={!wish.item.trim()}>
            <Icon name="clock" size={16} /> Pausar
          </Button>
        </form>
        {waiting.length === 0 ? (
          <Empty title="Nada en pausa">Los impulsos que pauses aparecerán aquí con su cuenta regresiva.</Empty>
        ) : (
          <ul className="rows wish-list">
            {waiting.map((w) => {
              const left = new Date(w.release_at).getTime() - now;
              const ready = left <= 0;
              const h = Math.floor(left / 3600_000);
              const m = Math.floor((left % 3600_000) / 60_000);
              return (
                <li key={w.id} className="wish">
                  <span className="row-main">
                    {w.item}
                    <small>{money(w.amount, cur)}</small>
                  </span>
                  {ready ? (
                    <span className="wish-actions">
                      <Button size="sm" variant="ghost" onClick={() => decide(w, 'descartado')}>
                        Ya no
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => decide(w, 'comprado')}>
                        Comprar
                      </Button>
                    </span>
                  ) : (
                    <span className="countdown">
                      <Icon name="clock" size={14} /> {h} h {m} min
                      <button type="button" className="link" onClick={() => decide(w, 'descartado')}>
                        Descartar
                      </button>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {decided.length > 0 && (
          <ul className="history">
            {decided.map((w) => (
              <li key={w.id}>
                <span>{w.item}</span>
                <span className={w.status === 'descartado' ? 'tone-pos' : 'muted'}>{w.status === 'descartado' ? 'Evitado' : 'Comprado'}</span>
                <button type="button" className="icon-btn" aria-label="Eliminar" onClick={() => remove('wishlist_48h', w.id)}>
                  <Icon name="trash" size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card eyebrow="Objetivos" title="Corto, mediano y largo plazo">
        <GoalsEditor />
      </Card>

      <Card eyebrow="Educación financiera" title="Recursos para tu etapa">
        <ul className="resources">
          {resourcesFor(stage).map((r) => (
            <li key={r.title} className={r.stages.includes(stage) ? 'match' : ''}>
              <Icon name="book" size={18} />
              <div>
                <p className="res-title">
                  {r.kind === 'libro' ? '' : 'Concepto · '}
                  {r.title}
                  {r.author && <span> · {r.author}</span>}
                  {r.stages.includes(stage) && <em className="tag">Para ti ahora</em>}
                </p>
                <p className="muted">{r.why}</p>
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
