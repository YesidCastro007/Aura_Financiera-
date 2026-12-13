// La voz de Aura Financial: cercana, empática y directa con los números.
// Genera mensajes a partir de los datos reales del usuario (sin APIs externas).

import { money } from './format';
import { annualEffective, type BucketStatus, type Diagnosis, emergencyFund, type PayoffResult } from './finance';
import type { Debt, Phase } from './types';

export interface Insight {
  tone: 'pos' | 'warn' | 'neg' | 'info';
  title: string;
  body: string;
}

interface Input {
  d: Diagnosis;
  stage: Phase;
  budget: BucketStatus[];
  fund: ReturnType<typeof emergencyFund>;
  debts: Debt[];
  payoff: PayoffResult | null;
  hormigaMonth: number;
  currency: string;
}

export function insights({ d, stage, budget, fund, debts, payoff, hormigaMonth, currency }: Input): Insight[] {
  const m = (n: number) => money(n, currency);
  const out: Insight[] = [];

  if (d.income <= 0) {
    out.push({ tone: 'info', title: 'Empecemos por tus números', body: 'Registra tu ingreso neto mensual. Sin ese dato no puedo calcular tu presupuesto ni tu plan.' });
    return out;
  }

  if (d.freeCashflow < 0) {
    out.push({ tone: 'neg', title: 'Estás gastando más de lo que entra', body: `Te faltan ${m(-d.freeCashflow)} al mes. Primero hay que cerrar esa brecha: revisa gastos variables y ocio antes de cualquier otra meta.` });
  } else {
    out.push({ tone: 'pos', title: `Te quedan ${m(d.freeCashflow)} libres al mes`, body: `Es el ${Math.round(d.savingsRate)}% de tu ingreso. Ese dinero tiene trabajo: ${stage === 'deudas' ? 'acelerar tus deudas' : stage === 'fondo' ? 'llenar tu fondo de emergencia' : stage === 'inversion' ? 'invertir de forma automática' : 'crear tu fondo de arranque'}.` });
  }

  if (d.debtToIncome > 30) {
    out.push({ tone: 'warn', title: 'Tus cuotas pesan demasiado', body: `Las cuotas mínimas se llevan el ${Math.round(d.debtToIncome)}% de tu ingreso. Lo sano es estar por debajo del 30%.` });
  }

  const basics = budget.find((b) => b.bucket === 'basicos');
  if (basics && basics.planned > basics.limit) {
    out.push({ tone: 'warn', title: 'Tus básicos superan el 50%', body: `Planeas ${m(basics.planned)} en básicos y el tope es ${m(basics.limit)}. Busca dónde recortar: arriendo, servicios o mercado.` });
  }
  const over = budget.filter((b) => b.ratio >= 1);
  if (over.length) {
    out.push({ tone: 'neg', title: 'Te pasaste este mes', body: `Superaste el límite en ${over.map((b) => (b.bucket === 'ocio' ? 'ocio' : b.bucket === 'basicos' ? 'básicos' : 'deudas y ahorro')).join(' y ')}. Frena lo no esencial hasta fin de mes.` });
  }

  if (hormigaMonth > 0) {
    out.push({ tone: 'warn', title: `Gastos hormiga: ${m(hormigaMonth)} este mes`, body: `Al año serían ${m(hormigaMonth * 12)}. No se trata de prohibirte nada, sino de decidir si eso vale más que tus metas.` });
  }

  const expensive = debts.filter((x) => !x.closed && annualEffective(x.rate, x.rate_type) > 25);
  if (expensive.length) {
    out.push({ tone: 'warn', title: 'Tienes deuda cara', body: `${expensive.map((x) => x.name).join(', ')} supera el 25% EA. Cada peso que abones ahí rinde más que casi cualquier inversión.` });
  }
  if (payoff && payoff.feasible && payoff.months > 0) {
    out.push({ tone: 'info', title: `Libre de deudas en ${payoff.months} meses`, body: `Con tu estrategia actual pagarías ${m(payoff.totalInterest)} en intereses. Sube el aporte extra y mira cómo se acorta.` });
  } else if (payoff && !payoff.feasible) {
    out.push({ tone: 'neg', title: 'Con estos pagos la deuda no baja', body: 'Tus cuotas no cubren los intereses. Necesitas un aporte extra o renegociar la tasa.' });
  }

  if (fund.monthlyFixed > 0) {
    if (fund.current < fund.monthlyFixed) {
      out.push({ tone: 'info', title: 'Arma tu fondo de arranque', body: `Meta inmediata: ${m(fund.monthlyFixed)} (un mes de gastos fijos) en una cuenta aparte, líquida y sin riesgo.` });
    } else if (fund.current < fund.target) {
      out.push({ tone: 'info', title: `Fondo de emergencia: ${fund.monthsCovered.toFixed(1)} meses cubiertos`, body: `Te faltan ${m(fund.target - fund.current)} para la meta.` });
    }
  }
  return out;
}

/** Versión hablada: una o dos frases, sin listas. */
export function voiceSummary(list: Insight[]): string {
  return list.slice(0, 2).map((i) => i.title).join('. ') + '.';
}

export interface Resource {
  kind: 'libro' | 'concepto';
  title: string;
  author?: string;
  stages: Phase[];
  why: string;
}

export const RESOURCES: Resource[] = [
  { kind: 'libro', title: 'El hombre más rico de Babilonia', author: 'George S. Clason', stages: ['diagnostico', 'deudas'], why: 'Págate primero a ti mismo: guarda al menos una décima parte de lo que ganas. La base de todo el plan.' },
  { kind: 'libro', title: 'La psicología del dinero', author: 'Morgan Housel', stages: ['fondo', 'inversion', 'deudas'], why: 'Tu comportamiento importa más que tu inteligencia financiera. Ideal para sostener hábitos y no abandonar el plan.' },
  { kind: 'libro', title: 'I Will Teach You to Be Rich', author: 'Ramit Sethi', stages: ['diagnostico', 'inversion'], why: 'Automatiza ahorro, pagos e inversión, y gasta sin culpa en lo que de verdad te importa.' },
  { kind: 'concepto', title: 'Diversificación', stages: ['inversion'], why: 'No pongas todo en un mismo activo. Un fondo indexado global ya te da cientos de empresas en una sola compra.' },
  { kind: 'concepto', title: 'Costo de oportunidad', stages: ['diagnostico', 'deudas', 'fondo'], why: 'Cada gasto es dinero que no estás invirtiendo. Un café diario de 6.000 pesos son más de 2 millones al año.' },
  { kind: 'concepto', title: 'Tasa de interés real e inflación', stages: ['fondo', 'inversion'], why: 'Si tu ahorro rinde 8% y la inflación es 5%, tu ganancia real es cerca de 2,9%. Compara siempre contra la inflación.' },
];

export function resourcesFor(stage: Phase): Resource[] {
  return [...RESOURCES].sort((a, b) => Number(b.stages.includes(stage)) - Number(a.stages.includes(stage)));
}
