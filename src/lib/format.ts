// Formato de moneda y fechas para es-CO.

const formatters = new Map<string, Intl.NumberFormat>();

export function money(value: number, currency = 'COP', compact = false): string {
  const key = `${currency}-${compact}`;
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency,
      maximumFractionDigits: compact ? 1 : currency === 'COP' ? 0 : 2,
      notation: compact ? 'compact' : 'standard',
    });
    formatters.set(key, f);
  }
  return f.format(Number.isFinite(value) ? value : 0);
}

export function pct(value: number, digits = 0): string {
  return `${(Number.isFinite(value) ? value : 0).toFixed(digits)}%`;
}

export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('es-CO', { day: '2-digit', month: 'short' });
}

export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString('es-CO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function monthLabel(date: Date): string {
  return date.toLocaleDateString('es-CO', { month: 'long', year: 'numeric' });
}

/** Convierte texto de un input (con puntos o comas de miles) a número. */
export function parseAmount(input: string): number {
  const clean = input.replace(/[^\d,.-]/g, '');
  if (!clean) return 0;
  // "1.250.000" o "1,250,000" → miles; "12,5" o "12.5" → decimal
  const lastSep = Math.max(clean.lastIndexOf(','), clean.lastIndexOf('.'));
  const decimals = lastSep >= 0 ? clean.length - lastSep - 1 : 0;
  if (lastSep >= 0 && decimals > 0 && decimals <= 2) {
    const int = clean.slice(0, lastSep).replace(/[.,]/g, '');
    return Number(`${int}.${clean.slice(lastSep + 1)}`) || 0;
  }
  return Number(clean.replace(/[.,]/g, '')) || 0;
}

export function uid(): string {
  return crypto.randomUUID();
}
