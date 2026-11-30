const nf0 = new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** €3.500 · €1.234,56 · −€110 (whole amounts drop the cents, like the design). */
export function eur(n: number, opts: { cents?: boolean } = {}): string {
  const r = Math.round(n * 100) / 100;
  const abs = Math.abs(r);
  const body = opts.cents || abs % 1 !== 0 ? nf2.format(abs) : nf0.format(abs);
  return (r < 0 ? '−' : '') + '€' + body;
}

/** Share of income as '39%' or '1.8%' under 10%. */
export function pct(part: number, whole: number): string {
  if (!whole) return '—';
  const p = (part / whole) * 100;
  return (p < 10 ? p.toFixed(1) : p.toFixed(0)) + '%';
}

/** Accepts '12,50', '12.50', '1.234,56', '€ 1 234.56'. Returns NaN when it isn't a number. */
export function parseAmount(raw: string): number {
  let s = raw.replace(/[^\d,.-]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '');
  return s === '' ? NaN : Number(s);
}

/** Value to put in an input when editing an amount: '1234,56' / '585'. */
export function amountInput(n: number): string {
  return n % 1 === 0 ? String(n) : n.toFixed(2).replace('.', ',');
}

export function uid(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);
}
