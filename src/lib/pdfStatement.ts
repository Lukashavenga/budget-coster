/**
 * Reads a Revolut PDF statement (English) into the same table a Revolut CSV export gives, so the
 * usual import takes it from there. pdf.js is loaded only when a PDF is picked.
 *
 * The PDF has, per currency: a balance summary, "Pending from …", then one table per product
 * ("Account transactions from …", "Personal and Group Pockets transactions from …") with the
 * columns Date | Description | Money out | Money in | Balance. Card and reference details sit
 * under each description in small print.
 */
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

export interface PdfItem { x: number; y: number; h: number; text: string }

export async function pdfItems(buf: ArrayBuffer): Promise<PdfItem[][]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const task = pdfjs.getDocument({ data: new Uint8Array(buf) });
  const doc = await task.promise;
  const pages: PdfItem[][] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const tc = await (await doc.getPage(p)).getTextContent();
    pages.push(tc.items.flatMap((it) => ('str' in it && it.str.trim()
      ? [{ x: it.transform[4], y: it.transform[5], h: it.height, text: it.str.trim() }]
      : [])));
  }
  await task.destroy();
  return pages;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** 'Dec 1, 2026' or '1 Dec 2026' → '2026-12-01' */
export function pdfDate(s: string): string | null {
  const m = s.match(/^([A-Za-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})$/) ?? s.match(/^(\d{1,2}) ([A-Za-z]{3})[a-z]*\.? (\d{4})$/);
  if (!m) return null;
  const [mon, day] = /\d/.test(m[1]) ? [m[2], m[1]] : [m[1], m[2]];
  const i = MONTHS.indexOf(mon.toLowerCase());
  return i < 0 ? null : `${m[3]}-${String(i + 1).padStart(2, '0')}-${day.padStart(2, '0')}`;
}

/** '€2,229.89', '1.59 ZAR', '-€3.00' → 2229.89 / 1.59 / -3 (English number format). */
const AMOUNT = /^-?[^\d\s-]{0,3}\s?-?\d{1,3}(,\d{3})*\.\d{2}(\s?[A-Z]{3})?$/;
const amountOf = (s: string) => Number(s.replace(/[^\d.-]/g, ''));

const IBAN = /\b[A-Z]{2}\d{2}[A-Z0-9]{10,30}\b/;

interface Line { y: number; h: number; items: PdfItem[]; text: string }

function toLines(items: PdfItem[]): Line[] {
  const lines: Line[] = [];
  for (const it of [...items].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const l = lines.find((x) => Math.abs(x.y - it.y) <= 2);
    if (l) l.items.push(it);
    else lines.push({ y: it.y, h: it.h, items: [it], text: '' });
  }
  for (const l of lines) {
    l.items.sort((a, b) => a.x - b.x);
    l.h = Math.max(...l.items.map((i) => i.h));
    l.text = l.items.map((i) => i.text).join(' ');
  }
  return lines;
}

export const PDF_HEADER = ['Type', 'Product', 'Started Date', 'Completed Date', 'Description', 'Amount', 'Fee', 'Currency', 'State', 'Balance', 'Counterparty IBAN'];

/** Statement pages → rows shaped like Revolut's CSV (PDF_HEADER first). Throws if no table is found. */
export function revolutPdfTable(pages: PdfItem[][], fileName: string): string[][] {
  type Row = { product: string; pending: boolean; date: string; desc: string; out: number; in: number; bal: number; details: string[]; lastY: number; h: number };
  const rows: Row[] = [];
  const currencyOf: string[] = [];
  let currency = '';
  let section: { product: string; pending: boolean } | null = null;
  let cols: { desc: number; out: number; in: number; bal: number } | null = null;
  let tables = 0;

  for (const items of pages) {
    let row: Row | null = null;
    for (const line of toLines(items)) {
      const t = line.text;
      const cur = t.match(/^([A-Z]{3}) Statement$/);
      if (cur) { if (cur[1] !== currency) { section = null; cols = null; } currency = cur[1]; continue; }
      if (/^Balance summary$/i.test(t)) { section = null; cols = null; continue; }
      if (/^Pending from /i.test(t)) { section = { product: '', pending: true }; cols = null; continue; }
      const sec = t.match(/^(.+?) transactions from /i);
      if (sec) {
        const name = sec[1].trim();
        section = { product: /^account$/i.test(name) ? 'Current' : /pocket|saving|vault/i.test(name) ? 'Savings' : name, pending: false };
        cols = null;
        continue;
      }
      const find = (re: RegExp) => line.items.find((i) => re.test(i.text))?.x;
      const out = find(/^Money out$/i), inn = find(/^Money in$/i), desc = find(/^Description$/i);
      if (out !== undefined && inn !== undefined && desc !== undefined) {
        cols = { desc, out, in: inn, bal: find(/^Balance$/i) ?? Infinity };
        if (section) tables++;
        continue;
      }
      if (!section || !cols) continue;

      const date = pdfDate(line.items[0].text);
      if (date) {
        const descText = line.items.filter((i) => i.x >= cols!.desc - 2 && i.x < cols!.out - 2 && !AMOUNT.test(i.text)).map((i) => i.text).join(' ');
        row = { product: section.product, pending: section.pending, date, desc: descText, out: NaN, in: NaN, bal: NaN, details: [], lastY: line.y, h: line.h };
        for (const a of line.items.filter((i) => i.x >= cols!.out - 5 && AMOUNT.test(i.text))) {
          const d = { out: Math.abs(a.x - cols.out), in: Math.abs(a.x - cols.in), bal: Math.abs(a.x - cols.bal) };
          const k = d.out <= d.in && d.out <= d.bal ? 'out' : d.in <= d.bal ? 'in' : 'bal';
          row[k] = amountOf(a.text);
        }
        rows.push(row);
        currencyOf.push(currency);
      } else if (row && line.h < row.h && row.lastY - line.y <= 10 && line.items[0].x >= cols.desc - 2) {
        row.details.push(t); // small print right under the row: "To: …", "Card: …", "Reference: …"
        row.lastY = line.y;
      } else row = null;
    }
  }
  if (!tables) {
    throw new Error(`Couldn't find a transactions table in ${fileName}. Only English Revolut PDF statements can be read; otherwise choose Excel or CSV in Revolut.`);
  }

  // Each row's balance should follow from the one before it in the same table. If it doesn't, the
  // columns were misread (money in taken for money out), so refuse rather than import wrong signs.
  let checked = 0, wrong = 0;
  rows.forEach((r, i) => {
    const prev = rows[i - 1];
    if (!prev || prev.product !== r.product || prev.pending || r.pending || currencyOf[i] !== currencyOf[i - 1] || !Number.isFinite(prev.bal) || !Number.isFinite(r.bal)) return;
    checked++;
    const amt = Number.isFinite(r.in) ? r.in : -(Number.isFinite(r.out) ? r.out : 0);
    if (Math.abs(prev.bal + amt - r.bal) > 0.005) wrong++;
  });
  if (checked >= 3 && wrong > checked / 5) {
    throw new Error(`The amounts in ${fileName} don't add up to its balances, so it wasn't imported. Please use the Excel or CSV export instead.`);
  }

  return [PDF_HEADER, ...rows.map((r, i) => {
    const amount = Number.isFinite(r.in) ? r.in : Number.isFinite(r.out) ? -r.out : NaN;
    const card = r.details.some((d) => /^Card:/i.test(d));
    const iban = r.details.find((d) => /^To:/i.test(d) && IBAN.test(d))?.match(IBAN)?.[0] ?? '';
    return [
      card ? 'Card Payment' : '', r.product, '', r.date, r.desc,
      Number.isFinite(amount) ? amount.toFixed(2) : '', '0', currencyOf[i],
      r.pending ? 'PENDING' : 'COMPLETED', Number.isFinite(r.bal) ? r.bal.toFixed(2) : '', iban,
    ];
  })];
}
