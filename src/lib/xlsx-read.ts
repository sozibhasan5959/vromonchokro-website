/**
 * Minimal .xlsx reader: every tab's cell values, nothing else (no styles, no formulas).
 * Used to read a Google Sheet shared by link, where Google's xlsx export is the only way to get all tabs at once.
 * Real date cells come back as serial numbers (like the Sheets API with SERIAL_NUMBER).
 */
import { strFromU8, unzipSync } from 'fflate';

export type XlsxCell = string | number | boolean | null;
export type XlsxTab = { title: string; values: XlsxCell[][] };

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) =>
  e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENT[e.toLowerCase()]);
const attr = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
/** Text of <t> runs, without phonetic hints. */
const texts = (xml: string) => [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => decode(m[1])).join('');
const colIndex = (ref: string) => { let n = 0; for (const ch of ref.replace(/\d+$/, '')) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; };

export function readXlsx(buf: Uint8Array, opts: { maxRows?: number; maxTabs?: number } = {}): XlsxTab[] {
  const maxRows = opts.maxRows ?? 8000;
  const files = unzipSync(buf, { filter: (f) => f.name.startsWith('xl/') && /\.(xml|rels)$/.test(f.name) });
  const txt = (n: string) => (files[n] ? strFromU8(files[n]) : '');

  const shared = [...txt('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1]));
  const rels = new Map<string, string>();
  for (const m of txt('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b[^>]*>/g)) {
    const id = attr(m[0], 'Id'); const target = attr(m[0], 'Target');
    if (id && target) rels.set(id, target.startsWith('/') ? target.slice(1) : `xl/${target}`);
  }
  const tabs: XlsxTab[] = [];
  for (const m of txt('xl/workbook.xml').matchAll(/<sheet\b[^>]*>/g)) {
    if (tabs.length >= (opts.maxTabs ?? 60)) break;
    const title = decode(attr(m[0], 'name') || '');
    const path = rels.get(attr(m[0], 'r:id') || '');
    if (!path || !files[path]) continue;
    const values: XlsxCell[][] = [];
    let next = 0;
    for (const row of txt(path).matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const r = Number(attr(row[0], 'r') || next + 1) - 1;
      next = r + 1;
      if (r >= maxRows) break;
      const cells: XlsxCell[] = [];
      let nc = 0;
      for (const c of (row[2] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = attr(c[0], 'r');
        const ci = ref ? colIndex(ref) : nc;
        nc = ci + 1;
        const t = attr(c[0], 't');
        const inner = c[2] || '';
        const v = inner.match(/<v>([\s\S]*?)<\/v>/)?.[1];
        let val: XlsxCell = null;
        if (t === 'inlineStr') val = texts(inner.match(/<is>([\s\S]*?)<\/is>/)?.[1] || '');
        else if (v === undefined) val = null;
        else if (t === 's') val = shared[Number(v)] ?? null;
        else if (t === 'str') val = decode(v);
        else if (t === 'b') val = v === '1';
        else if (t === 'e') val = null;
        else { const n = Number(v); val = Number.isFinite(n) ? n : decode(v); }
        if (val !== null && val !== '') cells[ci] = val;
      }
      values[r] = Array.from(cells, (x) => (x === undefined ? null : x));
    }
    tabs.push({ title, values: Array.from(values, (x) => x || []) });
  }
  return tabs;
}
