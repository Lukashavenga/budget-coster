/**
 * Reads the first sheet of an .xlsx workbook into rows of strings, in the browser and without a
 * library: an .xlsx is a zip of XML files. Cells stored as Excel dates come out as
 * 'YYYY-MM-DD HH:MM:SS' (the same shape as Revolut's CSV), other numbers as plain decimals.
 */

interface Entry { method: number; size: number; offset: number }

const u16 = (b: DataView, o: number) => b.getUint16(o, true);
const u32 = (b: DataView, o: number) => b.getUint32(o, true);

function zipEntries(buf: ArrayBuffer): Map<string, Entry> {
  const v = new DataView(buf);
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 22 - 0xffff); i--) {
    if (u32(v, i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('not a zip');
  const count = u16(v, eocd + 10);
  let p = u32(v, eocd + 16);
  const dec = new TextDecoder();
  const out = new Map<string, Entry>();
  for (let n = 0; n < count && u32(v, p) === 0x02014b50; n++) {
    const nameLen = u16(v, p + 28);
    const name = dec.decode(new Uint8Array(buf, p + 46, nameLen));
    out.set(name, { method: u16(v, p + 10), size: u32(v, p + 20), offset: u32(v, p + 42) });
    p += 46 + nameLen + u16(v, p + 30) + u16(v, p + 32);
  }
  return out;
}

async function readEntry(buf: ArrayBuffer, e: Entry): Promise<string> {
  const v = new DataView(buf);
  const start = e.offset + 30 + u16(v, e.offset + 26) + u16(v, e.offset + 28);
  const raw = new Uint8Array(buf, start, e.size);
  if (e.method === 0) return new TextDecoder().decode(raw);
  if (e.method !== 8) throw new Error('unsupported compression');
  const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Response(stream).text();
}

const xml = (s: string) => new DOMParser().parseFromString(s, 'application/xml');
const all = (n: Document | Element, tag: string) => Array.from(n.getElementsByTagNameNS('*', tag));
const first = (n: Document | Element, tag: string) => all(n, tag)[0] as Element | undefined;

/** Built-in number formats that show a date or time. */
const DATE_IDS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);
const isDateCode = (code: string) => /[dmyhs]/i.test(code.replace(/"[^"]*"|\[[^\]]*\]|\\./g, ''));

/** 'B12' → 1 */
function colIndex(ref: string): number {
  let n = 0;
  for (const c of ref.replace(/\d+$/, '').toUpperCase()) n = n * 26 + (c.charCodeAt(0) - 64);
  return n - 1;
}

function serialToDate(serial: number, date1904: boolean): string {
  const ms = Math.round((serial + (date1904 ? 1462 : 0) - 25569) * 86400000);
  return new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
}

export async function readXlsx(buf: ArrayBuffer): Promise<string[][]> {
  const files = zipEntries(buf);
  const get = async (name: string) => {
    const e = files.get(name);
    return e ? readEntry(buf, e) : null;
  };

  // Which file holds the first sheet.
  const wbText = await get('xl/workbook.xml');
  if (!wbText) throw new Error('no workbook');
  const wb = xml(wbText);
  const date1904 = /^(1|true)$/.test(first(wb, 'workbookPr')?.getAttribute('date1904') ?? '');
  const relId = first(wb, 'sheet')?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
  const rels = await get('xl/_rels/workbook.xml.rels');
  let target = rels && relId
    ? all(xml(rels), 'Relationship').find((r) => r.getAttribute('Id') === relId)?.getAttribute('Target')
    : undefined;
  if (target) target = target.startsWith('/') ? target.slice(1) : `xl/${target}`;
  else target = [...files.keys()].filter((k) => /^xl\/worksheets\/[^/]+\.xml$/.test(k)).sort()[0];
  const sheetText = target ? await get(target) : null;
  if (!sheetText) throw new Error('no sheet');

  // Text cells point into the shared-strings table.
  const ssText = await get('xl/sharedStrings.xml');
  const strings = ssText
    ? all(xml(ssText), 'si').map((si) => all(si, 't').filter((t) => t.parentElement?.localName !== 'rPh').map((t) => t.textContent ?? '').join(''))
    : [];

  // Style index → whether that style shows a date.
  const stText = await get('xl/styles.xml');
  const dateStyle: boolean[] = [];
  if (stText) {
    const st = xml(stText);
    const custom = new Map(all(st, 'numFmt').map((f) => [Number(f.getAttribute('numFmtId')), f.getAttribute('formatCode') ?? '']));
    const xfs = first(st, 'cellXfs');
    if (xfs) for (const xf of Array.from(xfs.children)) {
      const id = Number(xf.getAttribute('numFmtId') ?? 0);
      dateStyle.push(DATE_IDS.has(id) || (custom.has(id) && isDateCode(custom.get(id)!)));
    }
  }

  const rows: string[][] = [];
  for (const row of all(xml(sheetText), 'row')) {
    const out: string[] = [];
    let next = 0;
    for (const c of all(row, 'c')) {
      const ref = c.getAttribute('r');
      const i = ref ? colIndex(ref) : next;
      next = i + 1;
      const t = c.getAttribute('t') ?? 'n';
      const v = first(c, 'v')?.textContent ?? '';
      let val: string;
      if (t === 's') val = strings[Number(v)] ?? '';
      else if (t === 'inlineStr') val = all(c, 't').map((x) => x.textContent ?? '').join('');
      else if (t === 'b') val = v === '1' ? 'TRUE' : 'FALSE';
      else if (t === 'e') val = '';
      else if (t === 'n' && v !== '') {
        const n = Number(v);
        val = !Number.isFinite(n) ? v : dateStyle[Number(c.getAttribute('s') ?? 0)] ? serialToDate(n, date1904) : String(n);
      } else val = v;
      while (out.length < i) out.push('');
      out[i] = val;
    }
    if (out.some((x) => x.trim() !== '')) rows.push(out);
  }
  return rows;
}
