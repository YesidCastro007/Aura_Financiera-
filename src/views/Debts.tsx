import { useEffect, useMemo, useState } from 'react';
import { LineChart } from '../components/charts';
import { BudgetItemsEditor, DebtsEditor } from '../components/editors';
import { Card, Field, Meter, MoneyInput, Segmented, Stat } from '../components/ui';
import { useData } from '../data/store';
import { useFinance } from '../hooks/useFinance';
import { BUCKET_LABEL } from '../lib/categories';
import { addMonths, simulatePayoff, sortDebts } from '../lib/finance';
import { money } from '../lib/format';
import type { DebtStrategy } from '../lib/types';

/** Fase 2: presupuesto 50/30/20, Bola de Nieve vs Avalancha y fondo de emergencia. */

function useDebounced<T>(value: T, ms: number, onSettle: (v: T) => void) {
  useEffect(() => {
    const t = window.setTimeout(() => onSettle(value), ms);
    return () => window.clearTimeout(t);
  }, [value]);
}

export function Debts() {
  const { profile, data, updateProfile } = useData();
  const { d, budget, fund } = useFinance();
  const cur = profile.currency;

  // ---- Presupuesto ----
  const [pcts, setPcts] = useState({ b: profile.pct_basicos, o: profile.pct_ocio });
  const ahorro = 100 - pcts.b - pcts.o;
  const pctValid = ahorro >= 0 && pcts.b >= 0 && pcts.o >= 0;
  useDebounced(pcts, 600, (v) => {
    const a = 100 - v.b - v.o;
    if (a >= 0 && (v.b !== profile.pct_basicos || v.o !== profile.pct_ocio)) updateProfile({ pct_basicos: v.b, pct_ocio: v.o, pct_ahorro_deuda: a });
  });

  // ---- Deudas ----
  const [extra, setExtra] = useState(profile.extra_debt_payment);
  useDebounced(extra, 600, (v) => v !== profile.extra_debt_payment && updateProfile({ extra_debt_payment: v }));
  const open = useMemo(() => data.debts.filter((x) => !x.closed && x.balance > 0), [data.debts]);
  const sims = useMemo(
    () => ({
      bola_nieve: simulatePayoff(open, extra, 'bola_nieve'),
      avalancha: simulatePayoff(open, extra, 'avalancha'),
      base: simulatePayoff(open, 0, profile.debt_strategy),
    }),
    [open, extra, profile.debt_strategy],
  );
  const chosen = sims[profile.debt_strategy];
  const other = sims[profile.debt_strategy === 'avalancha' ? 'bola_nieve' : 'avalancha'];
  const maxExtra = Math.max(200_000, Math.round(Math.max(d.freeCashflow, d.income * 0.3) / 10_000) * 10_000);
  const len = Math.max(chosen.timeline.length, other.timeline.length, sims.base.timeline.length);
  const pad = (arr: number[]) => (len ? Array.from({ length: Math.min(len, 241) }, (_, i) => arr[i] ?? 0) : []);
  const now = new Date();
  const labels = pad([]).map((_, i) => (i === 0 ? 'Hoy' : `${i}m`));

  return (
    <div className="view">
      <header className="view-head">
        <p className="eyebrow">Fase 2 · Estrategia</p>
        <h1>Presupuesto y deudas</h1>
      </header>

      <Card eyebrow="Regla 50/30/20 adaptada" title="Presupuesto del mes">
        <div className="pct-editor">
          <Field label="Básicos (máx. 50%)">
            {(id) => <input id={id} type="range" min={30} max={70} value={pcts.b} onChange={(e) => setPcts((p) => ({ ...p, b: Number(e.target.value) }))} />}
          </Field>
          <Field label="Ocio y deseos">
            {(id) => <input id={id} type="range" min={0} max={40} value={pcts.o} onChange={(e) => setPcts((p) => ({ ...p, o: Number(e.target.value) }))} />}
          </Field>
          <p className={`pct-summary ${pctValid ? '' : 'tone-neg'}`}>
            {pcts.b}% básicos · {ahorro}% deudas, fondo e inversión · {pcts.o}% ocio
            {pcts.b > 50 && <span className="tone-warn"> · tus básicos superan el 50% recomendado</span>}
          </p>
        </div>

        <div className="budget-table" role="table" aria-label="Asignado vs planeado vs real">
          <div className="bt-row bt-head" role="row">
            <span role="columnheader">Bloque</span>
            <span role="columnheader">Asignado</span>
            <span role="columnheader">Planeado</span>
            <span role="columnheader">Real del mes</span>
          </div>
          {budget.map((b) => (
            <div key={b.bucket} className="bt-row" role="row">
              <span role="cell">
                {BUCKET_LABEL[b.bucket]} <small>{b.pct}%</small>
              </span>
              <span role="cell" className="num">{money(b.limit, cur)}</span>
              <span role="cell" className={`num ${b.planned > b.limit ? 'tone-warn' : ''}`}>{money(b.planned, cur)}</span>
              <span role="cell" className={`num ${b.ratio >= 1 ? 'tone-neg' : ''}`}>{money(b.spent, cur)}</span>
              <div className="bt-meter">
                <Meter value={b.spent} max={b.limit} marker={b.planned} label={`Ejecución ${BUCKET_LABEL[b.bucket]}`} />
              </div>
            </div>
          ))}
        </div>
        <p className="hint">La barra es el gasto real del mes; la marca vertical es lo planeado. Las cuotas mínimas de deuda cuentan en el bloque de deudas.</p>
        <h3 className="sub">Gastos planeados</h3>
        <BudgetItemsEditor />
      </Card>

      <Card eyebrow="Eliminación de deudas" title="Bola de Nieve vs Avalancha">
        <DebtsEditor />
        {open.length > 0 && (
          <>
            <div className="strategy">
              <Segmented<DebtStrategy>
                label="Estrategia"
                value={profile.debt_strategy}
                onChange={(debt_strategy) => updateProfile({ debt_strategy })}
                options={[
                  { value: 'bola_nieve', label: 'Bola de Nieve' },
                  { value: 'avalancha', label: 'Avalancha' },
                ]}
              />
              <p className="muted small">
                {profile.debt_strategy === 'bola_nieve'
                  ? 'De menor a mayor saldo: victorias rápidas que te mantienen motivado.'
                  : 'De mayor a menor tasa: pagas menos intereses en total.'}
              </p>
            </div>

            <div className="field">
              <label htmlFor="extra">Aporte extra mensual a deudas</label>
              <div className="slider-row">
                <input id="extra" type="range" min={0} max={maxExtra} step={10_000} value={Math.min(extra, maxExtra)} onChange={(e) => setExtra(Number(e.target.value))} />
                <MoneyInput value={extra} onChange={setExtra} currency={cur} />
              </div>
            </div>

            <div className="kpis kpis-3">
              <Stat
                label="Libre de deudas"
                value={chosen.feasible ? addMonths(now, chosen.months).toLocaleDateString('es-CO', { month: 'short', year: 'numeric' }) : 'No viable'}
                sub={chosen.feasible ? `${chosen.months} meses` : 'Las cuotas no cubren los intereses'}
                tone={chosen.feasible ? 'pos' : 'neg'}
              />
              <Stat label="Intereses totales" value={money(chosen.totalInterest, cur)} sub={`${other.strategy === 'avalancha' ? 'Avalancha' : 'Bola de Nieve'}: ${money(other.totalInterest, cur)}`} />
              <Stat
                label="Ahorro por aporte extra"
                value={money(Math.max(0, sims.base.totalInterest - chosen.totalInterest), cur)}
                sub={sims.base.feasible && chosen.feasible ? `${sims.base.months - chosen.months} meses antes` : 'vs. solo pagar mínimos'}
                tone="pos"
              />
            </div>

            <LineChart
              currency={cur}
              xTitle="Mes"
              xLabels={labels}
              series={[
                { name: profile.debt_strategy === 'avalancha' ? 'Avalancha' : 'Bola de Nieve', values: pad(chosen.timeline), tone: 'accent' },
                { name: other.strategy === 'avalancha' ? 'Avalancha' : 'Bola de Nieve', values: pad(other.timeline), tone: 'muted', dashed: true },
                { name: 'Solo mínimos', values: pad(sims.base.timeline), tone: 'warn', dashed: true },
              ]}
            />

            <h3 className="sub">Orden de pago</h3>
            <ol className="order">
              {sortDebts(open, profile.debt_strategy).map((x, i) => {
                const o = chosen.order.find((y) => y.id === x.id);
                return (
                  <li key={x.id}>
                    <span className="order-n">{i + 1}</span>
                    <span className="row-main">
                      {x.name}
                      <small>
                        {money(x.balance, cur)} · {x.rate}% {x.rate_type}
                      </small>
                    </span>
                    <span className="row-num">{o && Number.isFinite(o.payoffMonth) ? addMonths(now, o.payoffMonth).toLocaleDateString('es-CO', { month: 'short', year: '2-digit' }) : '—'}</span>
                  </li>
                );
              })}
            </ol>
          </>
        )}
      </Card>

      <Card eyebrow="Seguridad" title="Fondo de emergencia">
        <div className="field">
          <span className="label">Meta en meses de gastos fijos</span>
          <Segmented<'3' | '4' | '5' | '6'>
            label="Meses de meta"
            value={String(Math.min(6, Math.max(3, profile.emergency_months_target))) as '3'}
            onChange={(v) => updateProfile({ emergency_months_target: Number(v) })}
            options={[
              { value: '3', label: '3 meses' },
              { value: '4', label: '4' },
              { value: '5', label: '5' },
              { value: '6', label: '6 meses' },
            ]}
          />
        </div>
        <div className="fund">
          <div className="fund-head">
            <span className="big-num">{money(fund.current, cur)}</span>
            <span className="muted">de {money(fund.target, cur)}</span>
          </div>
          <Meter value={fund.current} max={fund.target} marker={fund.min} label="Progreso del fondo de emergencia" />
          <p className="hint">
            Gastos fijos + cuotas mínimas: {money(fund.monthlyFixed, cur)}/mes · cubres {fund.monthsCovered.toFixed(1)} meses · la marca indica el mínimo de 3 meses.
          </p>
        </div>
        <ul className="ladder-tips">
          <li>
            <b>Dónde guardarlo:</b> cuentas de ahorro de alto rendimiento, fondos de inversión colectiva (FIC) de bajo riesgo o CDT/CDE a corto plazo.
          </li>
          <li>
            <b>Prioridad:</b> liquidez y cero volatilidad. No es una inversión: es un seguro contra imprevistos.
          </li>
          <li>Marca tus cuentas como “fondo de emergencia” en Activos para que cuenten aquí.</li>
        </ul>
      </Card>
    </div>
  );
}
