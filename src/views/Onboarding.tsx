import { useState } from 'react';
import { AssetsEditor, BudgetItemsEditor, DebtsEditor, GoalsEditor, IncomeEditor } from '../components/editors';
import { Button, Card } from '../components/ui';
import { useData } from '../data/store';
import { useFinance } from '../hooks/useFinance';
import { money } from '../lib/format';

/** Fase 1: diagnóstico guiado en 5 pasos. Cada paso guarda en Supabase al instante. */
const STEPS = [
  { key: 'ingresos', title: '¿Cuánto entra cada mes?', lead: 'Empecemos por lo que de verdad recibes. Ingreso neto: después de salud, pensión y retenciones.' },
  { key: 'gastos', title: '¿A dónde se va?', lead: 'Primero lo fijo, luego lo variable. Usa promedios: no necesito exactitud, necesito honestidad.' },
  { key: 'deudas', title: 'Tus deudas, sin miedo', lead: 'Saldo, tasa y pago mínimo de cada una. Ponerlas a la vista es el primer paso para salir de ellas.' },
  { key: 'activos', title: 'Lo que ya tienes', lead: 'Ahorros, inversiones y propiedades. Marca qué parte es tu fondo de emergencia.' },
  { key: 'metas', title: '¿Para qué todo esto?', lead: 'Define al menos un objetivo de corto, mediano o largo plazo. El dinero sin propósito se escapa.' },
] as const;

export function Onboarding() {
  const [step, setStep] = useState(0);
  const { updateProfile, profile } = useData();
  const { d } = useFinance();
  const s = STEPS[step];
  const last = step === STEPS.length - 1;

  return (
    <div className="onboarding">
      <ol className="steps" aria-label="Progreso del diagnóstico">
        {STEPS.map((x, i) => (
          <li key={x.key} className={i === step ? 'current' : i < step ? 'done' : ''}>
            <button type="button" onClick={() => setStep(i)} aria-current={i === step ? 'step' : undefined}>
              <span>{i + 1}</span>
              <em>{x.key}</em>
            </button>
          </li>
        ))}
      </ol>

      <Card eyebrow={`Diagnóstico · paso ${step + 1} de ${STEPS.length}`} title={s.title}>
        <p className="lead">{s.lead}</p>
        {s.key === 'ingresos' && <IncomeEditor />}
        {s.key === 'gastos' && (
          <div className="stack">
            <h3 className="sub">Gastos fijos</h3>
            <BudgetItemsEditor kind="fijo" />
            <h3 className="sub">Gastos variables</h3>
            <BudgetItemsEditor kind="variable" />
          </div>
        )}
        {s.key === 'deudas' && <DebtsEditor />}
        {s.key === 'activos' && <AssetsEditor />}
        {s.key === 'metas' && <GoalsEditor />}
      </Card>

      <div className="onboarding-summary">
        <span>
          Ingreso <b>{money(d.income, profile.currency)}</b>
        </span>
        <span>
          Gastos <b>{money(d.fixed + d.variable, profile.currency)}</b>
        </span>
        <span>
          Patrimonio <b className={d.netWorth < 0 ? 'tone-neg' : ''}>{money(d.netWorth, profile.currency)}</b>
        </span>
      </div>

      <div className="onboarding-actions">
        <Button variant="ghost" onClick={() => setStep((x) => Math.max(0, x - 1))} disabled={step === 0}>
          Atrás
        </Button>
        {last ? (
          <Button onClick={() => updateProfile({ onboarding_done: true, plan_start_date: new Date().toISOString().slice(0, 10) })} disabled={d.income <= 0}>
            Ver mi diagnóstico
          </Button>
        ) : (
          <Button onClick={() => setStep((x) => x + 1)}>Siguiente</Button>
        )}
      </div>
      {last && d.income <= 0 && <p className="hint center">Necesito al menos un ingreso para calcular tu plan.</p>}
    </div>
  );
}
