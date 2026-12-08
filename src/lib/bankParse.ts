import type { BankTxn } from './types';
import { parseAmount } from './format';
import { readXlsx } from './xlsx';

/**
 * Reads bank exports (CSV, Excel .xlsx, or a Revolut PDF statement) into BankTxn rows. Columns are found by header name, so it copes with
 * bunq's and Revolut's layouts (and most other banks' CSVs) without a fixed column order.
 *
 * bunq:    "Date";"Interest Date";"Amount";"Account";"Counterparty";"Name";"Description"   (amounts like -12,50)
 * Revolut: Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance
 * ING:     "Datum","Naam / Omschrijving","Rekening","Tegenrekening","Code","Af Bij","Bedrag (EUR)","Mutatiesoort","Mededelingen"
 *          (comma or semicolon; amounts are unsigned, the sign is in "Af Bij": Af = out, Bij = in)
 */

export interface ParseResult {
  bank: string;
  rows: BankTxn[];
  /** Rows left out and why (pending, other currency, unreadable). */
  skipped: { reason: string; count: number }[];
  /** 3+ rows and not one of them is money out: the sign is probably in a column we don't read. */
  allIn: boolean;
}

function sniffDelimiter(headerLine: string): string {
  const counts = [';', ',', '\t'].map((d) => [d, headerLine.split(d).length] as const);
  return counts.sort((a, b) => b[1] - a[1])[0][0];
}

/** RFC-4180-ish CSV: quoted fields, doubled quotes, newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '');
  const firstLine = src.slice(0, src.search(/\r?\n/) === -1 ? undefined : src.search(/\r?\n/));
  const d = sniffDelimiter(firstLine);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let q = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) {
      if (c === '"' && src[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === d) { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((x) => x.trim() !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((x) => x.trim() !== '')) rows.push(row);
  return rows;
}

/** '2026-11-03', '2026-11-03 14:22:10', '03-11-2026', '03/11/2026', '20261103' → '2026-11-03' */
export function parseDate(raw: string): string | null {
  const s = raw.trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return null;
}

const normIban = (s: string) => s.replace(/\s+/g, '').toUpperCase();

/** Small, stable string hash (FNV-1a) for row ids. */
function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

function col(header: string[], ...names: string[]): number {
  const h = header.map((x) => x.trim().toLowerCase());
  for (const n of names) {
    const i = h.indexOf(n.toLowerCase());
    if (i >= 0) return i;
  }
  return -1;
}

const DATE_COLS = ['Date', 'Datum', 'Transaction Date', 'Booking Date', 'Boekdatum'];
const AMOUNT_COLS = ['Amount', 'Bedrag', 'Amount (EUR)', 'Bedrag (EUR)'];

/** Picks the reader from the file's first bytes, not its name: CSV/text, Excel .xlsx, or PDF. */
export async function parseBankFile(file: File): Promise<ParseResult> {
  const buf = await file.arrayBuffer();
  const head = new Uint8Array(buf, 0, Math.min(8, buf.byteLength));
  const starts = (...b: number[]) => b.every((x, i) => head[i] === x);
  if (starts(0x25, 0x50, 0x44, 0x46)) { // %PDF
    const { pdfItems, revolutPdfTable } = await import('./pdfStatement');
    let pages: Awaited<ReturnType<typeof pdfItems>>;
    try { pages = await pdfItems(buf); }
    catch { throw new Error(`Couldn't open ${file.name} as a PDF. Try the Excel or CSV export instead.`); }
    return parseBankRows(revolutPdfTable(pages, file.name), file.name);
  }
  if (starts(0xd0, 0xcf, 0x11, 0xe0)) { // old binary .xls
    throw new Error(`${file.name} is an old Excel (.xls) file. Open it in Excel and save it as .xlsx or CSV, then import that.`);
  }
  if (starts(0x50, 0x4b, 0x03, 0x04)) { // zip → .xlsx
    let rows: string[][];
    try { rows = await readXlsx(buf); }
    catch { throw new Error(`Couldn't read ${file.name} as an Excel workbook. Try the CSV export instead.`); }
    return parseBankRows(rows, file.name);
  }
  return parseBankCsv(new TextDecoder().decode(buf), file.name);
}

export function parseBankCsv(text: string, fileName = ''): ParseResult {
  return parseBankRows(parseCsv(text), fileName);
}

export function parseBankRows(table: string[][], fileName = ''): ParseResult {
  // Spreadsheets sometimes have a title or account block above the column headers.
  const start = table.slice(0, 20).findIndex((h) => col(h, 'Started Date', 'Completed Date', ...DATE_COLS) >= 0 && col(h, ...AMOUNT_COLS) >= 0);
  const rows = start > 0 ? table.slice(start) : table;
  if (rows.length < 2) throw new Error(`${fileName || 'That file'} has no transactions in it.`);
  const header = rows[0];
  const isRevolut = col(header, 'Started Date') >= 0 && col(header, 'State') >= 0;
  const iAfBij = col(header, 'Af Bij');
  const isIng = !isRevolut && iAfBij >= 0;
  const isBunq = !isRevolut && !isIng && (col(header, 'Interest Date') >= 0 || (col(header, 'Counterparty') >= 0 && col(header, 'Name') >= 0));
  const bank = isRevolut ? 'revolut' : isIng ? 'ing' : isBunq ? 'bunq' : 'csv';

  const iDate = isRevolut ? col(header, 'Completed Date', 'Started Date') : col(header, ...DATE_COLS);
  const iAmount = col(header, ...AMOUNT_COLS);
  if (iDate < 0 || iAmount < 0) {
    throw new Error(`Couldn't find date and amount columns in ${fileName || 'that file'}. Is it a bunq, ING or Revolut export?`);
  }
  const iFee = col(header, 'Fee');
  const iCur = col(header, 'Currency', 'Valuta');
  const iState = col(header, 'State');
  const iType = col(header, 'Type');
  const iProduct = col(header, 'Product');
  const iAccount = col(header, 'Account', 'Rekening', 'IBAN');
  const iCounter = col(header, 'Counterparty', 'Tegenrekening', 'Counterparty IBAN');
  const iName = col(header, 'Name', 'Naam', 'Naam / Omschrijving', 'Counterparty Name', 'Payee');
  const iDesc = col(header, 'Description', 'Omschrijving', 'Mededelingen');

  const skipped = new Map<string, number>();
  const skip = (r: string) => skipped.set(r, (skipped.get(r) ?? 0) + 1);
  const seen = new Map<string, number>();
  const out: BankTxn[] = [];

  for (const r of rows.slice(1)) {
    const get = (i: number) => (i >= 0 ? (r[i] ?? '').trim() : '');
    if (isRevolut && get(iState) && get(iState).toUpperCase() !== 'COMPLETED') { skip(`not completed (${get(iState).toLowerCase()})`); continue; }
    const currency = get(iCur).toUpperCase();
    if (currency && currency !== 'EUR') { skip(`in ${currency}`); continue; }
    const date = parseDate(get(iDate));
    let amount = parseAmount(get(iAmount));
    if (!date || !Number.isFinite(amount)) { skip('unreadable'); continue; }
    if (isIng) amount = get(iAfBij).toLowerCase() === 'af' ? -Math.abs(amount) : Math.abs(amount);
    if (iFee >= 0) {
      const fee = parseAmount(get(iFee));
      if (Number.isFinite(fee)) amount -= Math.abs(fee);
    }
    amount = Math.round(amount * 100) / 100;
    if (amount === 0) { skip('zero amount'); continue; }

    const account = isRevolut
      ? `Revolut ${get(iProduct) || 'Current'}`.trim()
      : get(iAccount) ? normIban(get(iAccount)) : bank === 'bunq' ? 'bunq' : fileName || 'Account';
    const description = get(iDesc);
    const payee = isRevolut ? description : get(iName) || description;
    const counterparty = iCounter >= 0 && get(iCounter) ? normIban(get(iCounter)) : undefined;
    const type = isRevolut ? get(iType) : '';
    const typeNote = /top.?up|exchange/i.test(type) ? type.toLowerCase() : '';

    // Identical rows on the same day (two coffees) stay distinct via an occurrence counter.
    const key = [bank, account, date, amount.toFixed(2), payee, description].join('|');
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);

    out.push({
      id: 'b' + hash(key + '#' + n),
      bank, account, date, amount, payee: payee || '(no name)',
      description: typeNote && !description.toLowerCase().includes(typeNote) ? `${description} · ${typeNote}` : description,
      ...(type ? { kind: type } : {}),
      counterparty,
      status: 'new',
    });
  }
  const allIn = out.length >= 3 && !out.some((r) => r.amount < 0);
  return { bank, rows: out, allIn, skipped: [...skipped].map(([reason, count]) => ({ reason, count })) };
}
