import { useData } from '../data/store';
import { BUCKET_LABEL, EXPENSE_CATEGORIES } from '../lib/categories';
import { annualEffective } from '../lib/finance';
import { money, uid } from '../lib/format';
import type { Asset, AssetKind, BudgetItem, Bucket, Debt, Goal, Horizon, IncomeSource } from '../lib/types';
import { ListEditor } from './ListEditor';
import { Field, MoneyInput, NumberInput, Segmented } from './ui';

// Editores CRUD de la Fase 1 (diagnóstico). Se usan en el onboarding y en las vistas.

const required = (v: string) => (v.trim() ? null : 'Escribe un nombre.');

export function IncomeEditor() {
  const { data, upsert, remove, profile } = useData();
  return (
    <ListEditor<IncomeSource>
      items={data.income_sources}
      emptyTitle="Sin fuentes de ingreso"
      emptyText="Agrega tu salario, ventas, honorarios o cualquier entrada mensual neta."
      addLabel="Agregar ingreso"
      formTitle={(n) => (n ? 'Nueva fuente de ingreso' : 'Editar ingreso')}
      newItem={() => ({ id: uid(), name: '', amount: 0 })}
      validate={(d) => required(d.name) ?? (d.amount > 0 ? null : 'El monto debe ser mayor a cero.')}
      onSave={(r) => upsert('income_sources', r)}
      onDelete={(id) => remove('income_sources', id)}
      renderRow={(r) => (
        <>
          <span className="row-main">{r.name}</span>
          <span className="row-num">{money(r.amount, profile.currency)}</span>
        </>
      )}
      renderForm={(d, set) => (
        <>
          <Field label="Fuente">{(id) => <input id={id} value={d.name} onChange={(e) => set({ name: e.target.value })} placeholder="Salario, negocio, arriendo…" autoFocus />}</Field>
          <Field label="Monto neto mensual" hint="Lo que realmente recibes, después de descuentos.">{(id) => <MoneyInput id={id} value={d.amount} onChange={(amount) => set({ amount })} currency={profile.currency} />}</Field>
        </>
      )}
    />
  );
}

export function BudgetItemsEditor({ kind }: { kind?: 'fijo' | 'variable' }) {
  const { data, upsert, remove, profile } = useData();
  const items = kind ? data.budget_items.filter((i) => i.kind === kind) : data.budget_items;
  return (
    <ListEditor<BudgetItem>
      items={items}
      emptyTitle={kind === 'variable' ? 'Sin gastos variables' : kind === 'fijo' ? 'Sin gastos fijos' : 'Sin gastos planeados'}
      emptyText={kind === 'variable' ? 'Mercado, transporte, salidas: lo que cambia cada mes (usa un promedio).' : 'Arriendo o hipoteca, servicios, internet, seguros, colegio.'}
      addLabel={kind === 'variable' ? 'Agregar gasto variable' : kind === 'fijo' ? 'Agregar gasto fijo' : 'Agregar gasto'}
      formTitle={(n) => (n ? 'Nuevo gasto' : 'Editar gasto')}
      newItem={() => ({ id: uid(), name: '', category: 'Vivienda', amount: 0, kind: kind ?? 'fijo', bucket: 'basicos' })}
      validate={(d) => required(d.name) ?? (d.amount > 0 ? null : 'El monto debe ser mayor a cero.')}
      onSave={(r) => upsert('budget_items', r)}
      onDelete={(id) => remove('budget_items', id)}
      renderRow={(r) => (
        <>
          <span className="row-main">
            {r.name}
            <small>
              {r.category} · {BUCKET_LABEL[r.bucket]}
            </small>
          </span>
          <span className="row-num">{money(r.amount, profile.currency)}</span>
        </>
      )}
      renderForm={(d, set) => (
        <>
          <Field label="Concepto">{(id) => <input id={id} value={d.name} onChange={(e) => set({ name: e.target.value })} placeholder="Arriendo, internet, mercado…" autoFocus />}</Field>
          <Field label="Monto mensual">{(id) => <MoneyInput id={id} value={d.amount} onChange={(amount) => set({ amount })} currency={profile.currency} />}</Field>
          <Field label="Categoría">
            {(id) => (
              <select
                id={id}
                value={d.category}
                onChange={(e) => {
                  const cat = EXPENSE_CATEGORIES.find((c) => c.name === e.target.value);
                  set({ category: e.target.value, bucket: cat?.bucket ?? d.bucket });
                }}
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c.name}>{c.name}</option>
                ))}
              </select>
            )}
          </Field>
          <div className="field">
            <span className="label">Tipo</span>
            <Segmented label="Tipo de gasto" value={d.kind} onChange={(kind) => set({ kind })} options={[{ value: 'fijo', label: 'Fijo' }, { value: 'variable', label: 'Variable' }]} />
          </div>
          <div className="field">
            <span className="label">Bloque del presupuesto</span>
            <Segmented<Bucket>
              label="Bloque"
              value={d.bucket}
              onChange={(bucket) => set({ bucket })}
              options={[
                { value: 'basicos', label: 'Básicos' },
                { value: 'ahorro_deuda', label: 'Deuda/ahorro' },
                { value: 'ocio', label: 'Ocio' },
              ]}
            />
          </div>
        </>
      )}
    />
  );
}

export function DebtsEditor() {
  const { data, upsert, remove, profile } = useData();
  return (
    <ListEditor<Debt>
      items={data.debts}
      emptyTitle="Sin deudas registradas"
      emptyText="Si no tienes deudas, excelente: sigue al fondo de emergencia. Si tienes, inclúyelas todas, también las pequeñas."
      addLabel="Agregar deuda"
      formTitle={(n) => (n ? 'Nueva deuda' : 'Editar deuda')}
      newItem={() => ({ id: uid(), name: '', balance: 0, rate: 0, rate_type: 'EA', min_payment: 0, closed: false })}
      validate={(d) => required(d.name) ?? (d.balance < 0 ? 'El saldo no puede ser negativo.' : null)}
      onSave={(r) => upsert('debts', { ...r, closed: r.closed || r.balance === 0 })}
      onDelete={(id) => remove('debts', id)}
      renderRow={(r) => (
        <>
          <span className="row-main">
            {r.name}
            <small>
              {r.rate}% {r.rate_type}
              {r.rate_type === 'EM' ? ` (${annualEffective(r.rate, 'EM').toFixed(1)}% EA)` : ''} · mínimo {money(r.min_payment, profile.currency)}
              {r.closed ? ' · pagada' : ''}
            </small>
          </span>
          <span className="row-num">{money(r.balance, profile.currency)}</span>
        </>
      )}
      renderForm={(d, set) => (
        <>
          <Field label="Nombre">{(id) => <input id={id} value={d.name} onChange={(e) => set({ name: e.target.value })} placeholder="Tarjeta Visa, crédito de libre inversión…" autoFocus />}</Field>
          <Field label="Saldo total">{(id) => <MoneyInput id={id} value={d.balance} onChange={(balance) => set({ balance })} currency={profile.currency} />}</Field>
          <div className="grid-2">
            <Field label="Tasa de interés">{(id) => <NumberInput id={id} value={d.rate} onChange={(rate) => set({ rate })} suffix="%" />}</Field>
            <div className="field">
              <span className="label">Tipo de tasa</span>
              <Segmented label="Tipo de tasa" value={d.rate_type} onChange={(rate_type) => set({ rate_type })} options={[{ value: 'EA', label: 'EA' }, { value: 'EM', label: 'EM' }]} />
            </div>
          </div>
          <Field label="Pago mínimo mensual">{(id) => <MoneyInput id={id} value={d.min_payment} onChange={(min_payment) => set({ min_payment })} currency={profile.currency} />}</Field>
          <label className="check">
            <input type="checkbox" checked={d.closed} onChange={(e) => set({ closed: e.target.checked })} /> Ya está pagada
          </label>
        </>
      )}
    />
  );
}

const KIND_LABEL: Record<AssetKind, string> = { liquidez: 'Liquidez', inversion: 'Inversión', propiedad: 'Propiedad', otro: 'Otro' };

export function AssetsEditor() {
  const { data, upsert, remove, profile } = useData();
  return (
    <ListEditor<Asset>
      items={data.assets}
      emptyTitle="Sin activos registrados"
      emptyText="Cuentas de ahorro, CDT, fondos, acciones, vivienda, vehículo."
      addLabel="Agregar activo"
      formTitle={(n) => (n ? 'Nuevo activo' : 'Editar activo')}
      newItem={() => ({ id: uid(), name: '', kind: 'liquidez', value: 0, risk_level: 1, is_emergency_fund: false })}
      validate={(d) => required(d.name)}
      onSave={(r) => upsert('assets', r)}
      onDelete={(id) => remove('assets', id)}
      renderRow={(r) => (
        <>
          <span className="row-main">
            {r.name}
            <small>
              {KIND_LABEL[r.kind]}
              {r.risk_level ? ` · nivel ${r.risk_level}` : ''}
              {r.is_emergency_fund ? ' · fondo de emergencia' : ''}
            </small>
          </span>
          <span className="row-num">{money(r.value, profile.currency)}</span>
        </>
      )}
      renderForm={(d, set) => (
        <>
          <Field label="Nombre">{(id) => <input id={id} value={d.name} onChange={(e) => set({ name: e.target.value })} placeholder="Cuenta de ahorros, CDT, fondo indexado…" autoFocus />}</Field>
          <Field label="Valor actual">{(id) => <MoneyInput id={id} value={d.value} onChange={(value) => set({ value })} currency={profile.currency} />}</Field>
          <div className="field">
            <span className="label">Tipo</span>
            <Segmented<AssetKind>
              label="Tipo de activo"
              value={d.kind}
              onChange={(kind) => set({ kind, risk_level: kind === 'propiedad' || kind === 'otro' ? null : (d.risk_level ?? 1) })}
              options={(Object.keys(KIND_LABEL) as AssetKind[]).map((k) => ({ value: k, label: KIND_LABEL[k] }))}
            />
          </div>
          <div className="field">
            <span className="label">Escalera de riesgo</span>
            <Segmented<'0' | '1' | '2' | '3'>
              label="Nivel de riesgo"
              value={String(d.risk_level ?? 0) as '0'}
              onChange={(v) => set({ risk_level: v === '0' ? null : (Number(v) as 1 | 2 | 3) })}
              options={[
                { value: '0', label: 'N/A' },
                { value: '1', label: '1 · Seguro' },
                { value: '2', label: '2 · Moderado' },
                { value: '3', label: '3 · Alto' },
              ]}
            />
          </div>
          <label className="check">
            <input type="checkbox" checked={d.is_emergency_fund} onChange={(e) => set({ is_emergency_fund: e.target.checked })} /> Es parte de mi fondo de emergencia
          </label>
        </>
      )}
    />
  );
}

const HORIZON_LABEL: Record<Horizon, string> = { corto: 'Corto plazo (< 1 año)', mediano: 'Mediano (1–5 años)', largo: 'Largo (> 5 años)' };

export function GoalsEditor() {
  const { data, upsert, remove, profile } = useData();
  return (
    <ListEditor<Goal>
      items={data.goals}
      emptyTitle="Sin objetivos todavía"
      emptyText="¿Para qué quieres el dinero? Viaje, vivienda, estudios, retiro, independencia."
      addLabel="Agregar objetivo"
      formTitle={(n) => (n ? 'Nuevo objetivo' : 'Editar objetivo')}
      newItem={() => ({ id: uid(), title: '', horizon: 'corto', target_amount: null, current_amount: 0, due_date: null, done: false })}
      validate={(d) => required(d.title)}
      onSave={(r) => upsert('goals', r)}
      onDelete={(id) => remove('goals', id)}
      renderRow={(r) => (
        <>
          <span className="row-main">
            {r.done ? '✓ ' : ''}
            {r.title}
            <small>
              {HORIZON_LABEL[r.horizon]}
              {r.due_date ? ` · ${new Date(r.due_date + 'T00:00:00').toLocaleDateString('es-CO', { month: 'short', year: 'numeric' })}` : ''}
            </small>
          </span>
          <span className="row-num">{r.target_amount ? `${Math.round((r.current_amount / r.target_amount) * 100)}%` : ''}</span>
        </>
      )}
      renderForm={(d, set) => (
        <>
          <Field label="Objetivo">{(id) => <input id={id} value={d.title} onChange={(e) => set({ title: e.target.value })} placeholder="Viaje, cuota inicial, retiro…" autoFocus />}</Field>
          <div className="field">
            <span className="label">Horizonte</span>
            <Segmented<Horizon> label="Horizonte" value={d.horizon} onChange={(horizon) => set({ horizon })} options={[{ value: 'corto', label: 'Corto' }, { value: 'mediano', label: 'Mediano' }, { value: 'largo', label: 'Largo' }]} />
          </div>
          <div className="grid-2">
            <Field label="Meta">{(id) => <MoneyInput id={id} value={d.target_amount ?? 0} onChange={(v) => set({ target_amount: v || null })} currency={profile.currency} />}</Field>
            <Field label="Llevas">{(id) => <MoneyInput id={id} value={d.current_amount} onChange={(current_amount) => set({ current_amount })} currency={profile.currency} />}</Field>
          </div>
          <Field label="Fecha objetivo">{(id) => <input id={id} type="date" value={d.due_date ?? ''} onChange={(e) => set({ due_date: e.target.value || null })} />}</Field>
          <label className="check">
            <input type="checkbox" checked={d.done} onChange={(e) => set({ done: e.target.checked })} /> Cumplido
          </label>
        </>
      )}
    />
  );
}
