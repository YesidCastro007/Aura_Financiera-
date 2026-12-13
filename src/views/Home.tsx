import { useState } from 'react';
import { AssetsEditor, BudgetItemsEditor, DebtsEditor, GoalsEditor, IncomeEditor } from '../components/editors';
import { Button, Card, Icon, Meter, Segmented, Stat } from '../components/ui';
import { useData } from '../data/store';
import { speak } from '../hooks/useSpeech';
import { useFinance } from '../hooks/useFinance';
import { resourcesFor, voiceSummary } from '../lib/advisor';
import { BUCKET_LABEL } from '../lib/categories';
import { PHASE_LABEL, PHASE_MONTHS, planMonth } from '../lib/finance';
import { money, pct } from '../lib/format';
import type { Phase } from '../lib/types';
import { Onboarding } from './Onboarding';

type Section = 'ingresos' | 'gastos' | 'deudas' | 'activos' | 'metas';
const PHASES: Phase[] = ['diagnostico', 'deudas', 'fondo', 'inversion'];

export function Home({ go }: { go: (v: 'registrar' | 'deudas' | 'plan') => void }) {
  const { profile, data } = useData();
  const { d, budget, stage, tips, hormiga, fund } = useFinance();
  const [section, setSection] = useState<Section>('ingresos');
  const cur = profile.currency;

  if (!profile.onboarding_done) return <Onboarding />;

  const month = planMonth(profile.plan_start_date);
  const resources = resourcesFor(stage).slice(0, 2);
  const firstName = profile.display_name?.split(' ')[0];

  return (
    <div className="view">
      <header className="view-head">
        <p className="eyebrow">Mes {month} de 12 · {PHASE_MONTHS[stage]}</p>
        <h1>{firstName ? `Hola, ${firstName}.` : 'Tu diagnóstico'}</h1>
        <ol className="phase-track" aria-label="Etapa del plan">
          {PHASES.map((p) => (
            <li key={p} className={p === stage ? 'current' : PHASES.indexOf(p) < PHASES.indexOf(stage) ? 'done' : ''}>
              <span>{PHASE_LABEL[p]}</span>
            </li>
          ))}
        </ol>
      </header>

      <div className="kpis">
        <Stat label="Patrimonio neto" value={money(d.netWorth, cur)} sub={`Activos ${money(d.totalAssets, cur, true)} · Deudas ${money(d.totalDebt, cur, true)}`} tone={d.netWorth < 0 ? 'neg' : undefined} />
        <Stat label="Ingreso neto mensual" value={money(d.income, cur)} sub={`${data.income_sources.length} fuente${data.income_sources.length === 1 ? '' : 's'}`} />
        <Stat label="Flujo libre" value={money(d.freeCashflow, cur)} sub={`${pct(d.savingsRate)} del ingreso`} tone={d.freeCashflow < 0 ? 'neg' : 'pos'} />
        <Stat label="Fondo de emergencia" value={`${fund.monthsCovered.toFixed(1)} meses`} sub={`Meta ${profile.emergency_months_target} meses`} tone={fund.monthsCovered < 3 ? 'warn' : 'pos'} />
      </div>

      <div className="split">
        <Card
          eyebrow="Aura Financial"
          title="Lo que veo en tus números"
          action={
            <Button variant="ghost" size="sm" onClick={() => speak(voiceSummary(tips))} aria-label="Escuchar resumen">
              <Icon name="speaker" size={16} /> Escuchar
            </Button>
          }
        >
          <ul className="insights">
            {tips.map((t) => (
              <li key={t.title} className={`insight insight-${t.tone}`}>
                <p className="insight-title">{t.title}</p>
                <p>{t.body}</p>
              </li>
            ))}
          </ul>
        </Card>

        <div className="stack">
          <Card eyebrow="Este mes" title="Presupuesto 50/30/20" action={<Button variant="ghost" size="sm" onClick={() => go('deudas')}>Detalle</Button>}>
            <div className="buckets">
              {budget.map((b) => (
                <div key={b.bucket} className="bucket">
                  <div className="bucket-head">
                    <span>
                      {BUCKET_LABEL[b.bucket]} <small>{b.pct}%</small>
                    </span>
                    <span className="num">
                      {money(b.spent, cur, true)} <small>/ {money(b.limit, cur, true)}</small>
                    </span>
                  </div>
                  <Meter value={b.spent} max={b.limit} label={BUCKET_LABEL[b.bucket]} />
                </div>
              ))}
            </div>
            <Button size="sm" onClick={() => go('registrar')}>
              <Icon name="mic" size={16} /> Registrar gasto
            </Button>
          </Card>

          <Card eyebrow="Hábitos" title="Gastos hormiga">
            {hormiga.count === 0 ? (
              <p className="muted">Nada detectado este mes. Sigue registrando tus gastos pequeños: ahí se esconden.</p>
            ) : (
              <>
                <p className="big-num tone-warn">{money(hormiga.total, cur)}</p>
                <p className="muted">
                  {hormiga.count} gastos pequeños este mes · {money(hormiga.yearlyProjection, cur)} proyectado al año
                </p>
                <ul className="chips">
                  {hormiga.top.map(([c, v]) => (
                    <li key={c}>
                      {c} <b>{money(v, cur, true)}</b>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Card>
        </div>
      </div>

      <Card eyebrow="Fase 1" title="Tu diagnóstico" action={<span className="muted small">Toca una fila para editar</span>}>
        <Segmented<Section>
          label="Sección del diagnóstico"
          value={section}
          onChange={setSection}
          options={[
            { value: 'ingresos', label: 'Ingresos' },
            { value: 'gastos', label: 'Gastos' },
            { value: 'deudas', label: 'Deudas' },
            { value: 'activos', label: 'Activos' },
            { value: 'metas', label: 'Metas' },
          ]}
        />
        <div className="section-body">
          {section === 'ingresos' && <IncomeEditor />}
          {section === 'gastos' && <BudgetItemsEditor />}
          {section === 'deudas' && <DebtsEditor />}
          {section === 'activos' && <AssetsEditor />}
          {section === 'metas' && <GoalsEditor />}
        </div>
      </Card>

      <Card eyebrow="Para tu etapa" title="Lecturas y conceptos" action={<Button variant="ghost" size="sm" onClick={() => go('plan')}>Ver todo</Button>}>
        <ul className="resources">
          {resources.map((r) => (
            <li key={r.title}>
              <Icon name="book" size={18} />
              <div>
                <p className="res-title">
                  {r.title}
                  {r.author && <span> · {r.author}</span>}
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
