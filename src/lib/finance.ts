// Motor de cálculo de Aura Financial. Funciones puras y testeables:
// sin React, sin Supabase. Toda la metodología financiera vive aquí.

import { categoryDef } from './categories';
import type {
  Asset,
  BudgetItem,
  Bucket,
  Debt,
  DebtStrategy,
  IncomeSource,
  Phase,
  Profile,
  RateType,
  Transaction,
} from './types';

// ---------------------------------------------------------------------
// Tasas
// ---------------------------------------------------------------------

/** Tasa mensual efectiva a partir de una tasa en % EA o EM. */
export function monthlyRate(rate: number, type: RateType): number {
  const r = rate / 100;
  return type === 'EM' ? r : Math.pow(1 + r, 1 / 12) - 1;
}

/** Tasa efectiva anual equivalente (para comparar deudas EA y EM). */
export function annualEffective(rate: number, type: RateType): number {
  return type === 'EA' ? rate : (Math.pow(1 + rate / 100, 12) - 1) * 100;
}

/** Tasa real aproximada (Fisher): (1 + nominal) / (1 + inflación) − 1. */
export function realRate(nominalEA: number, inflation: number): number {
  return ((1 + nominalEA / 100) / (1 + inflation / 100) - 1) * 100;
}

// ---------------------------------------------------------------------
// Diagnóstico
// ---------------------------------------------------------------------

export interface Diagnosis {
  income: number;
  fixed: number;
  variable: number;
  debtMinimums: number;
  totalDebt: number;
  totalAssets: number;
  netWorth: number;
  freeCashflow: number;
  debtToIncome: number; // % de ingreso comprometido en cuotas mínimas
  savingsRate: number; // % del ingreso que queda libre
}

export function diagnose(incomes: IncomeSource[], items: BudgetItem[], debts: Debt[], assets: Asset[]): Diagnosis {
  const income = sum(incomes.map((i) => i.amount));
  const fixed = sum(items.filter((i) => i.kind === 'fijo').map((i) => i.amount));
  const variable = sum(items.filter((i) => i.kind === 'variable').map((i) => i.amount));
  const open = debts.filter((d) => !d.closed);
  const debtMinimums = sum(open.map((d) => d.min_payment));
  const totalDebt = sum(open.map((d) => d.balance));
  const totalAssets = sum(assets.map((a) => a.value));
  const freeCashflow = income - fixed - variable - debtMinimums;
  return {
    income,
    fixed,
    variable,
    debtMinimums,
    totalDebt,
    totalAssets,
    netWorth: totalAssets - totalDebt,
    freeCashflow,
    debtToIncome: income > 0 ? (debtMinimums / income) * 100 : 0,
    savingsRate: income > 0 ? (freeCashflow / income) * 100 : 0,
  };
}

// ---------------------------------------------------------------------
// Presupuesto 50/30/20 adaptado
// ---------------------------------------------------------------------

export interface BucketStatus {
  bucket: Bucket;
  pct: number;
  limit: number; // asignado según la regla
  planned: number; // lo que el usuario presupuestó
  spent: number; // ejecución real del mes
  ratio: number; // spent / limit
}

export function bucketLimits(profile: Pick<Profile, 'pct_basicos' | 'pct_ahorro_deuda' | 'pct_ocio'>, income: number) {
  return {
    basicos: (income * profile.pct_basicos) / 100,
    ahorro_deuda: (income * profile.pct_ahorro_deuda) / 100,
    ocio: (income * profile.pct_ocio) / 100,
  } satisfies Record<Bucket, number>;
}

export function isSameMonth(iso: string, ref = new Date()): boolean {
  const d = new Date(iso);
  return d.getFullYear() === ref.getFullYear() && d.getMonth() === ref.getMonth();
}

export function budgetStatus(
  profile: Profile,
  income: number,
  items: BudgetItem[],
  debts: Debt[],
  txs: Transaction[],
  ref = new Date(),
): BucketStatus[] {
  const limits = bucketLimits(profile, income);
  const monthTx = txs.filter((t) => t.type === 'egreso' && isSameMonth(t.occurred_at, ref));
  const pcts: Record<Bucket, number> = {
    basicos: profile.pct_basicos,
    ahorro_deuda: profile.pct_ahorro_deuda,
    ocio: profile.pct_ocio,
  };
  return (['basicos', 'ahorro_deuda', 'ocio'] as Bucket[]).map((bucket) => {
    let planned = sum(items.filter((i) => i.bucket === bucket).map((i) => i.amount));
    if (bucket === 'ahorro_deuda') planned += sum(debts.filter((d) => !d.closed).map((d) => d.min_payment));
    const spent = sum(monthTx.filter((t) => (t.bucket ?? categoryDef(t.category)?.bucket) === bucket).map((t) => t.amount));
    const limit = limits[bucket];
    return { bucket, pct: pcts[bucket], limit, planned, spent, ratio: limit > 0 ? spent / limit : 0 };
  });
}

/** Alerta sutil: devuelve un mensaje si el gasto acerca o supera el límite de su bloque. */
export function budgetAlert(status: BucketStatus[], tx: Pick<Transaction, 'type' | 'amount' | 'bucket'>): string | null {
  if (tx.type !== 'egreso' || !tx.bucket) return null;
  const s = status.find((b) => b.bucket === tx.bucket);
  if (!s || s.limit <= 0) return null;
  const after = (s.spent + tx.amount) / s.limit;
  if (after >= 1) return `Con este gasto superas el límite del bloque (${Math.round(after * 100)}%).`;
  if (after >= 0.85) return `Vas en el ${Math.round(after * 100)}% del límite de este bloque.`;
  return null;
}

// ---------------------------------------------------------------------
// Gastos hormiga
// ---------------------------------------------------------------------

/**
 * Un gasto es "hormiga" si es pequeño (≤ umbral) y está en una categoría
 * propensa, o si es el 3.º gasto pequeño de la misma categoría en 7 días.
 */
export function detectHormiga(
  tx: Pick<Transaction, 'type' | 'amount' | 'category' | 'occurred_at'>,
  history: Transaction[],
  threshold: number,
): boolean {
  if (tx.type !== 'egreso' || tx.amount > threshold) return false;
  if (categoryDef(tx.category)?.hormigaProne) return true;
  const since = new Date(tx.occurred_at).getTime() - 7 * 86_400_000;
  const similar = history.filter(
    (h) =>
      h.type === 'egreso' &&
      h.category === tx.category &&
      h.amount <= threshold &&
      new Date(h.occurred_at).getTime() >= since,
  );
  return similar.length >= 2;
}

export function hormigaSummary(txs: Transaction[], ref = new Date()) {
  const month = txs.filter((t) => t.is_hormiga && isSameMonth(t.occurred_at, ref));
  const total = sum(month.map((t) => t.amount));
  const byCategory = new Map<string, number>();
  month.forEach((t) => byCategory.set(t.category, (byCategory.get(t.category) ?? 0) + t.amount));
  return {
    count: month.length,
    total,
    yearlyProjection: total * 12,
    top: [...byCategory.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3),
  };
}

// ---------------------------------------------------------------------
// Eliminación de deudas: Bola de Nieve vs Avalancha
// ---------------------------------------------------------------------

export interface PayoffResult {
  strategy: DebtStrategy;
  months: number; // meses hasta quedar libre de deudas
  totalInterest: number;
  totalPaid: number;
  order: { id: string; name: string; payoffMonth: number }[];
  timeline: number[]; // saldo total al final de cada mes (índice 0 = hoy)
  feasible: boolean; // false si con los pagos actuales la deuda nunca baja
}

export function sortDebts(debts: Debt[], strategy: DebtStrategy): Debt[] {
  const open = debts.filter((d) => !d.closed && d.balance > 0);
  return strategy === 'bola_nieve'
    ? [...open].sort((a, b) => a.balance - b.balance)
    : [...open].sort((a, b) => annualEffective(b.rate, b.rate_type) - annualEffective(a.rate, a.rate_type));
}

export function simulatePayoff(debts: Debt[], extra: number, strategy: DebtStrategy, maxMonths = 600): PayoffResult {
  const ordered = sortDebts(debts, strategy);
  const state = ordered.map((d) => ({
    id: d.id,
    name: d.name,
    balance: d.balance,
    r: monthlyRate(d.rate, d.rate_type),
    min: d.min_payment,
    paidOff: 0,
  }));
  const budget = sum(state.map((s) => s.min)) + Math.max(0, extra);
  const timeline = [sum(state.map((s) => s.balance))];
  let totalInterest = 0;
  let totalPaid = 0;
  let month = 0;

  while (state.some((s) => s.balance > 0.5) && month < maxMonths) {
    month++;
    // 1) intereses
    for (const s of state) {
      if (s.balance <= 0) continue;
      const i = s.balance * s.r;
      s.balance += i;
      totalInterest += i;
    }
    // 2) pagos mínimos
    let available = budget;
    for (const s of state) {
      if (s.balance <= 0) continue;
      const pay = Math.min(s.min, s.balance, available);
      s.balance -= pay;
      available -= pay;
      totalPaid += pay;
    }
    // 3) excedente (extra + cuotas liberadas) a la deuda prioritaria
    for (const s of state) {
      if (available <= 0) break;
      if (s.balance <= 0) continue;
      const pay = Math.min(s.balance, available);
      s.balance -= pay;
      available -= pay;
      totalPaid += pay;
    }
    for (const s of state) if (s.balance <= 0.5 && !s.paidOff) { s.balance = 0; s.paidOff = month; }
    const total = sum(state.map((s) => s.balance));
    timeline.push(total);
    // Si la deuda total crece 24 meses seguidos, no es viable
    if (month > 24 && total >= timeline[month - 24]) {
      return { strategy, months: Infinity, totalInterest, totalPaid, order: mapOrder(state), timeline, feasible: false };
    }
  }
  const feasible = state.every((s) => s.balance <= 0.5);
  return { strategy, months: feasible ? month : Infinity, totalInterest, totalPaid, order: mapOrder(state), timeline, feasible };
}

function mapOrder(state: { id: string; name: string; paidOff: number }[]) {
  return state.map((s) => ({ id: s.id, name: s.name, payoffMonth: s.paidOff || Infinity }));
}

export function addMonths(date: Date, months: number): Date {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
}

// ---------------------------------------------------------------------
// Fondo de emergencia
// ---------------------------------------------------------------------

export function emergencyFund(items: BudgetItem[], debts: Debt[], assets: Asset[], monthsTarget: number) {
  const monthlyFixed =
    sum(items.filter((i) => i.kind === 'fijo').map((i) => i.amount)) +
    sum(debts.filter((d) => !d.closed).map((d) => d.min_payment));
  const current = sum(assets.filter((a) => a.is_emergency_fund).map((a) => a.value));
  const min = monthlyFixed * 3;
  const target = monthlyFixed * monthsTarget;
  return {
    monthlyFixed,
    current,
    min,
    target,
    monthsCovered: monthlyFixed > 0 ? current / monthlyFixed : 0,
    progress: target > 0 ? Math.min(1, current / target) : 0,
  };
}

// ---------------------------------------------------------------------
// Inversión: interés compuesto y escalera de riesgo
// ---------------------------------------------------------------------

/** A = P(1 + r/n)^(nt): valor futuro de un capital inicial. */
export function compound(P: number, annualRatePct: number, n: number, years: number): number {
  return P * Math.pow(1 + annualRatePct / 100 / n, n * years);
}

export interface CompoundPoint {
  year: number;
  contributed: number; // capital + aportes
  value: number; // valor con intereses
}

/**
 * Proyección año a año con capital inicial P y aporte mensual constante.
 * Capitaliza n veces al año; los aportes se suman al cierre de cada mes.
 */
export function compoundSeries(P: number, monthly: number, annualRatePct: number, n: number, years: number): CompoundPoint[] {
  const points: CompoundPoint[] = [{ year: 0, contributed: P, value: P }];
  const effMonthly = Math.pow(1 + annualRatePct / 100 / n, n / 12) - 1;
  let value = P;
  let contributed = P;
  for (let m = 1; m <= years * 12; m++) {
    value = value * (1 + effMonthly) + monthly;
    contributed += monthly;
    if (m % 12 === 0) points.push({ year: m / 12, contributed, value });
  }
  return points;
}

export function riskLadder(assets: Asset[]) {
  const invest = assets.filter((a) => a.risk_level);
  const total = sum(invest.map((a) => a.value));
  const level = (l: 1 | 2 | 3) => sum(invest.filter((a) => a.risk_level === l).map((a) => a.value));
  const l1 = level(1);
  const l2 = level(2);
  const l3 = level(3);
  const l3pct = total > 0 ? (l3 / total) * 100 : 0;
  return {
    total,
    levels: [
      { level: 1, value: l1, pct: total > 0 ? (l1 / total) * 100 : 0 },
      { level: 2, value: l2, pct: total > 0 ? (l2 / total) * 100 : 0 },
      { level: 3, value: l3, pct: l3pct },
    ],
    level3Warning: l3pct > 10,
  };
}

// ---------------------------------------------------------------------
// Etapa del usuario y hoja de ruta
// ---------------------------------------------------------------------

/** Etapa actual según los datos reales (no solo el calendario). */
export function currentStage(
  profile: Profile,
  d: Diagnosis,
  fund: ReturnType<typeof emergencyFund>,
  debts: Debt[],
): Phase {
  if (!profile.onboarding_done || d.income <= 0) return 'diagnostico';
  if (fund.current < fund.monthlyFixed) return 'diagnostico'; // falta el fondo de arranque
  const expensive = debts.some((x) => !x.closed && x.balance > 0 && annualEffective(x.rate, x.rate_type) > 12);
  if (expensive) return 'deudas';
  if (fund.current < fund.target) return 'fondo';
  return 'inversion';
}

export function planMonth(planStart: string, ref = new Date()): number {
  const s = new Date(planStart + 'T00:00:00');
  const m = (ref.getFullYear() - s.getFullYear()) * 12 + (ref.getMonth() - s.getMonth()) + 1;
  return Math.min(12, Math.max(1, m));
}

export const PHASE_LABEL: Record<Phase, string> = {
  diagnostico: 'Diagnóstico y presupuesto base',
  deudas: 'Eliminación de deudas',
  fondo: 'Fondo de emergencia',
  inversion: 'Inversión y diversificación',
};

export const PHASE_MONTHS: Record<Phase, string> = {
  diagnostico: 'Meses 1–2',
  deudas: 'Meses 3–6',
  fondo: 'Meses 7–9',
  inversion: 'Meses 10–12',
};

export function sum(values: number[]): number {
  return values.reduce((a, b) => a + (Number(b) || 0), 0);
}
