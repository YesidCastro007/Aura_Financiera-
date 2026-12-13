// Tipos de dominio. Reflejan 1:1 las tablas de supabase/schema.sql.

export type Bucket = 'basicos' | 'ahorro_deuda' | 'ocio';
export type TxType = 'ingreso' | 'egreso';
export type PaymentMethod = 'efectivo' | 'debito' | 'credito' | 'transferencia' | 'nequi' | 'daviplata' | 'otro';
export type TxSource = 'voz' | 'texto' | 'manual';
export type DebtStrategy = 'bola_nieve' | 'avalancha';
export type RateType = 'EA' | 'EM';
export type AssetKind = 'liquidez' | 'inversion' | 'propiedad' | 'otro';
export type Horizon = 'corto' | 'mediano' | 'largo';
export type Phase = 'diagnostico' | 'deudas' | 'fondo' | 'inversion';
export type WishStatus = 'en_espera' | 'comprado' | 'descartado';

interface Row {
  id: string;
  created_at?: string;
  updated_at?: string;
}
interface Owned extends Row {
  user_id?: string;
}

export interface Profile extends Row {
  display_name: string | null;
  currency: string;
  onboarding_done: boolean;
  pct_basicos: number;
  pct_ahorro_deuda: number;
  pct_ocio: number;
  debt_strategy: DebtStrategy;
  extra_debt_payment: number;
  emergency_months_target: number;
  hormiga_threshold: number;
  plan_start_date: string;
}

export interface IncomeSource extends Owned {
  name: string;
  amount: number;
}

export interface BudgetItem extends Owned {
  name: string;
  category: string;
  amount: number;
  kind: 'fijo' | 'variable';
  bucket: Bucket;
}

export interface Debt extends Owned {
  name: string;
  balance: number;
  rate: number;
  rate_type: RateType;
  min_payment: number;
  closed: boolean;
}

export interface Asset extends Owned {
  name: string;
  kind: AssetKind;
  value: number;
  risk_level: 1 | 2 | 3 | null;
  is_emergency_fund: boolean;
}

export interface Transaction extends Owned {
  occurred_at: string;
  type: TxType;
  amount: number;
  category: string;
  bucket: Bucket | null;
  payment_method: PaymentMethod;
  description: string | null;
  source: TxSource;
  raw_input: string | null;
  is_hormiga: boolean;
}

export interface Goal extends Owned {
  title: string;
  horizon: Horizon;
  target_amount: number | null;
  current_amount: number;
  due_date: string | null;
  done: boolean;
}

export interface Milestone extends Owned {
  month: number;
  phase: Phase;
  title: string;
  done: boolean;
  done_at: string | null;
  sort_order: number;
}

export interface WishItem extends Owned {
  item: string;
  amount: number;
  reason: string | null;
  status: WishStatus;
  release_at: string;
  decided_at: string | null;
}

/** Mapa tabla → tipo de fila. Lo usa la capa de datos genérica. */
export interface Tables {
  income_sources: IncomeSource;
  budget_items: BudgetItem;
  debts: Debt;
  assets: Asset;
  transactions: Transaction;
  goals: Goal;
  roadmap_milestones: Milestone;
  wishlist_48h: WishItem;
}
export type TableName = keyof Tables;

export const TABLES: TableName[] = [
  'income_sources',
  'budget_items',
  'debts',
  'assets',
  'transactions',
  'goals',
  'roadmap_milestones',
  'wishlist_48h',
];

export const DEFAULT_PROFILE: Omit<Profile, 'id'> = {
  display_name: null,
  currency: 'COP',
  onboarding_done: false,
  pct_basicos: 50,
  pct_ahorro_deuda: 30,
  pct_ocio: 20,
  debt_strategy: 'avalancha',
  extra_debt_payment: 0,
  emergency_months_target: 6,
  hormiga_threshold: 25000,
  plan_start_date: new Date().toISOString().slice(0, 10),
};
