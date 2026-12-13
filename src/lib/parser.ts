import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, PAYMENT_METHODS, type CategoryDef } from './categories';
import type { Bucket, PaymentMethod, TxType } from './types';

/**
 * Intérprete local de lenguaje natural para registrar movimientos.
 * Funciona 100% en el navegador (sin APIs externas), con texto escrito o
 * con la transcripción del micrófono. Ejemplos:
 *   "Gasté 15 dólares en un almuerzo de trabajo"
 *   "pagué 45 mil de domicilio con nequi"
 *   "me pagaron la quincena 1.800.000"
 */
export interface ParsedEntry {
  amount: number | null;
  type: TxType;
  category: string;
  bucket: Bucket | null;
  payment_method: PaymentMethod;
  description: string;
  /** Campos que no se pudieron deducir con seguridad y conviene revisar. */
  uncertain: ('amount' | 'category' | 'payment_method')[];
  foreignCurrency: string | null;
}

const INCOME_HINTS = [
  'me pagaron', 'recibí', 'recibi', 'ingreso', 'ingresó', 'ingreso de', 'cobré', 'cobre', 'gané', 'gane',
  'me consignaron', 'me transfirieron', 'me llegó', 'me llego', 'entró', 'entro', 'salario', 'sueldo', 'quincena', 'vendí', 'vendi',
];

const UNITS: Record<string, number> = {
  cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9,
  diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciséis: 16, dieciseis: 16, diecisiete: 17,
  dieciocho: 18, diecinueve: 19, veinte: 20, veintiuno: 21, veintiún: 21, veintiun: 21, veintidós: 22, veintidos: 22,
  veintitrés: 23, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiséis: 26, veintiseis: 26, veintisiete: 27,
  veintiocho: 28, veintinueve: 29, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80,
  noventa: 90, cien: 100, ciento: 100, doscientos: 200, doscientas: 200, trescientos: 300, trescientas: 300,
  cuatrocientos: 400, cuatrocientas: 400, quinientos: 500, quinientas: 500, seiscientos: 600, seiscientas: 600,
  setecientos: 700, setecientas: 700, ochocientos: 800, ochocientas: 800, novecientos: 900, novecientas: 900,
};

function normalize(s: string): string {
  return s.toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Convierte números escritos en palabras ("veinte mil", "un millón doscientos mil") a dígitos. */
export function wordsToNumber(text: string): string {
  const tokens = text.split(' ');
  const clean = (raw: string) => raw.replace(/[.,;:!?]$/, '');
  const out: string[] = [];
  let total = 0;
  let current = 0;
  let inNumber = false;
  const flush = () => {
    if (inNumber) out.push(String(total + current));
    total = 0;
    current = 0;
    inNumber = false;
  };
  for (let i = 0; i < tokens.length; i++) {
    const raw = tokens[i];
    const t = clean(raw);
    const next = clean(tokens[i + 1] ?? '');
    const isArticle = t === 'un' || t === 'una' || t === 'uno';
    if (t in UNITS && (!isArticle || inNumber || /^(mil|millón|millon)$/.test(next))) {
      current += UNITS[t];
      inNumber = true;
    } else if (t === 'mil' && (inNumber || !/^\d/.test(out[out.length - 1] ?? ''))) {
      total += (current || 1) * 1000;
      current = 0;
      inNumber = true;
    } else if ((t === 'millón' || t === 'millon' || t === 'millones') && inNumber) {
      total = (total + current) * 1_000_000;
      current = 0;
    } else if (t === 'y' && inNumber && clean(tokens[i + 1] ?? '') in UNITS) {
      continue;
    } else {
      flush();
      out.push(raw);
    }
  }
  flush();
  return out.join(' ');
}

/** Extrae el monto: "$15.000", "15 mil", "15k", "1,5 millones", "1 millón 200 mil", "15 dólares". */
export function extractAmount(text: string): { amount: number | null; currency: string | null } {
  const t = wordsToNumber(normalize(text));
  let currency: string | null = null;
  if (/(d[oó]lar|usd|us\$)/.test(t)) currency = 'USD';
  else if (/(euro|eur\b|€)/.test(t)) currency = 'EUR';

  const re =
    /(\$\s*)?(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d+)?)\s*(k\b|mil\b|lucas?\b|millones\b|mill[oó]n\b|palos?\b)?(?:\s*(?:y\s*)?(\d+(?:[.,]\d+)?)\s*(mil\b|k\b))?/g;
  let best: number | null = null;
  for (const m of t.matchAll(re)) {
    const raw = m[2];
    let n: number;
    if (/^\d{1,3}([.,]\d{3})+$/.test(raw)) n = Number(raw.replace(/[.,]/g, ''));
    else if (/^\d{1,3}([.,]\d{3})+[.,]\d{1,2}$/.test(raw)) {
      const sep = Math.max(raw.lastIndexOf(','), raw.lastIndexOf('.'));
      n = Number(raw.slice(0, sep).replace(/[.,]/g, '') + '.' + raw.slice(sep + 1));
    } else n = Number(raw.replace(',', '.'));
    const mult = m[3] ?? '';
    if (/^(k|mil|lucas?)$/.test(mult)) n *= 1000;
    else if (/^(millones|mill[oó]n|palos?)$/.test(mult)) n *= 1_000_000;
    if (m[4]) n += Number(m[4].replace(',', '.')) * 1000;
    // Ignora números que parecen hora o fecha pequeños sin contexto de dinero si ya hay otro mayor
    if (Number.isFinite(n) && n > 0 && (best === null || n > best)) best = n;
  }
  return { amount: best, currency };
}

function matchCategory(text: string, list: CategoryDef[]): CategoryDef | null {
  let best: { def: CategoryDef; pos: number } | null = null;
  for (const def of list) {
    for (const k of def.keywords) {
      const re = new RegExp(`(^|[^\\p{L}])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:s|es)?(?![\\p{L}])`, 'u');
      const m = re.exec(text);
      if (m && (best === null || m.index < best.pos)) best = { def, pos: m.index };
    }
  }
  return best?.def ?? null;
}

function matchPayment(text: string): PaymentMethod | null {
  // El orden importa: "tarjeta de crédito" antes que "tarjeta".
  for (const p of PAYMENT_METHODS) {
    if (p.keywords.some((k) => text.includes(k))) return p.value;
  }
  if (/\btarjeta\b/.test(text)) return 'debito';
  return null;
}

export function parseEntry(input: string): ParsedEntry {
  const text = normalize(input);
  const isIncome = INCOME_HINTS.some((h) => text.includes(h));
  const type: TxType = isIncome ? 'ingreso' : 'egreso';
  const { amount, currency } = extractAmount(text);

  const cat = matchCategory(text, isIncome ? INCOME_CATEGORIES : EXPENSE_CATEGORIES);
  const fallback = isIncome ? 'Otros ingresos' : 'Otros';
  const pay = matchPayment(text);

  const uncertain: ParsedEntry['uncertain'] = [];
  if (amount === null) uncertain.push('amount');
  if (!cat) uncertain.push('category');
  if (!pay) uncertain.push('payment_method');

  const description = input.trim().replace(/\s+/g, ' ').slice(0, 280);
  const category = cat?.name ?? fallback;
  return {
    amount,
    type,
    category,
    bucket: type === 'ingreso' ? null : (cat?.bucket ?? 'basicos'),
    payment_method: pay ?? 'efectivo',
    description: description.charAt(0).toUpperCase() + description.slice(1),
    uncertain,
    foreignCurrency: currency,
  };
}
