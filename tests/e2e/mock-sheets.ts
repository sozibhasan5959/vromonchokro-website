import http from 'node:http';
import { strToU8, zipSync } from 'fflate';

/**
 * A tiny stand-in for the Google Sheets API (and Google's token endpoint) for E2E tests.
 * The app talks to it when SHEETS_API_BASE / GOOGLE_TOKEN_URL point here (local .env only).
 * Supports exactly the calls src/lib/server/google-sheets.ts makes.
 */
type Cell = string | number | boolean;
/** public: readable by link (CSV export); apiDenied: not shared with the service account (API answers 403). */
type Book = { tabs: Record<string, Cell[][]>; writable: boolean; public?: boolean; apiDenied?: boolean };
export const books: Record<string, Book> = {};
export const calls: { method: string; path: string }[] = [];

const colNum = (letters: string) => letters.split('').reduce((n, c) => n * 26 + (c.charCodeAt(0) - 64), 0) - 1;
function parseRange(r: string): { tab: string; row: number | null; col: number | null } {
  const m = r.match(/^(?:'((?:[^']|'')+)'|([^!]+))(?:!([A-Z]+)(\d+))?$/);
  if (!m) throw new Error(`bad range ${r}`);
  const tab = (m[1] ?? m[2]).replace(/''/g, "'");
  return { tab, row: m[4] ? Number(m[4]) - 1 : null, col: m[3] ? colNum(m[3]) : null };
}

const xml = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const colName = (i: number) => { let c = '', n = i + 1; while (n > 0) { const r = (n - 1) % 26; c = String.fromCharCode(65 + r) + c; n = Math.floor((n - 1) / 26); } return c; };
/** The book as Google's .xlsx export: shared strings, numbers as <v>, empty cells left out. */
export function toXlsx(b: Book): Uint8Array {
  const strings: string[] = [];
  const sid = (t: string) => { let i = strings.indexOf(t); if (i < 0) { i = strings.length; strings.push(t); } return i; };
  const files: Record<string, Uint8Array> = {};
  const titles = Object.keys(b.tabs);
  titles.forEach((t, i) => {
    const rows = b.tabs[t].map((row, r) => {
      const cells = row.map((v, c) => {
        if (v === '' || v === null || v === undefined) return '';
        const ref = `${colName(c)}${r + 1}`;
        if (typeof v === 'number') return `<c r="${ref}"><v>${v}</v></c>`;
        if (typeof v === 'boolean') return `<c r="${ref}" t="b"><v>${v ? 1 : 0}</v></c>`;
        return `<c r="${ref}" t="s"><v>${sid(v)}</v></c>`;
      }).join('');
      return cells ? `<row r="${r + 1}">${cells}</row>` : '';
    }).join('');
    files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(`<?xml version="1.0"?><worksheet><sheetData>${rows}</sheetData></worksheet>`);
  });
  files['xl/sharedStrings.xml'] = strToU8(`<?xml version="1.0"?><sst>${strings.map((t) => `<si><t xml:space="preserve">${xml(t)}</t></si>`).join('')}</sst>`);
  files['xl/workbook.xml'] = strToU8(`<?xml version="1.0"?><workbook><sheets>${titles.map((t, i) => `<sheet name="${xml(t)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`);
  files['xl/_rels/workbook.xml.rels'] = strToU8(`<?xml version="1.0"?><Relationships>${titles.map((_, i) => `<Relationship Id="rId${i + 1}" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`);
  return zipSync(files);
}

export function serial(day: string) {
  return Math.round((Date.parse(`${day}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86400000);
}
export function cellAt(id: string, tab: string, row: number, col: number) {
  return books[id]?.tabs[tab]?.[row]?.[col];
}

function send(res: http.ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

export function startMockSheets(port = 3999): Promise<http.Server> {
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      try {
        const url = new URL(req.url || '/', `http://127.0.0.1:${port}`);
        calls.push({ method: req.method || 'GET', path: url.pathname });
        if (url.pathname === '/token' && req.method === 'POST') {
          const assertion = new URLSearchParams(raw).get('assertion') || '';
          if (assertion.split('.').length !== 3) return send(res, 400, { error: 'invalid_grant' });
          return send(res, 200, { access_token: 'mock-token', expires_in: 3600, token_type: 'Bearer' });
        }
        const exp = url.pathname.match(/^\/spreadsheets\/d\/([^/]+)\/export$/);
        if (exp) {
          const b = books[decodeURIComponent(exp[1])];
          if (!b?.public) { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<html>Sign in</html>'); }
          if (url.searchParams.get('format') === 'xlsx') {
            res.writeHead(200, { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
            return res.end(Buffer.from(toXlsx(b)));
          }
          const tab = Object.values(b.tabs)[Number(url.searchParams.get('gid') || 0)];
          if (!tab) { res.writeHead(400, { 'Content-Type': 'text/html' }); return res.end('bad gid'); }
          const esc = (v: Cell) => { const t = String(v ?? ''); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
          res.writeHead(200, { 'Content-Type': 'text/csv' });
          return res.end(tab.map((r) => r.map(esc).join(',')).join('\n'));
        }
        const authed = req.headers.authorization === 'Bearer mock-token' || url.searchParams.get('key');
        if (!authed) return send(res, 401, { error: { message: 'unauthenticated' } });
        const add = url.pathname.match(/^\/v4\/spreadsheets\/([^/:]+):batchUpdate$/);
        if (add) {
          const b = books[decodeURIComponent(add[1])];
          if (!b) return send(res, 404, { error: { message: 'Requested entity was not found' } });
          if (b.apiDenied || !b.writable || url.searchParams.get('key')) return send(res, 403, { error: { message: 'The caller does not have permission' } });
          for (const r of (raw ? JSON.parse(raw) : {}).requests || []) {
            const title = r.addSheet?.properties?.title;
            if (title && !b.tabs[title]) b.tabs[title] = [];
          }
          return send(res, 200, { replies: [] });
        }
        const m = url.pathname.match(/^\/v4\/spreadsheets\/([^/]+)(?:\/values(?::(batchGet|batchUpdate)|\/(.+)))?$/);
        if (!m) return send(res, 404, { error: { message: 'not found' } });
        const book = books[decodeURIComponent(m[1])];
        if (!book) return send(res, 404, { error: { message: 'Requested entity was not found' } });
        if (book.apiDenied) return send(res, 403, { error: { message: 'The caller does not have permission' } });
        const write = req.method === 'POST';
        if (write && (!book.writable || url.searchParams.get('key'))) return send(res, 403, { error: { message: 'The caller does not have permission' } });
        const body = raw ? JSON.parse(raw) : {};
        const formatted = url.searchParams.get('valueRenderOption') === 'FORMATTED_VALUE';
        const fmt = (v: Cell | undefined) => (v === undefined ? undefined : formatted ? String(v) : v);

        if (!m[2] && !m[3]) return send(res, 200, { sheets: Object.keys(book.tabs).map((title, i) => ({ properties: { title, sheetId: i } })) });
        if (m[2] === 'batchGet') {
          const ranges = url.searchParams.getAll('ranges');
          return send(res, 200, {
            valueRanges: ranges.map((r) => {
              const p = parseRange(r);
              if (p.row === null) return { range: r, values: book.tabs[p.tab] || [] }; // a whole tab
              const v = fmt(book.tabs[p.tab]?.[p.row]?.[p.col!]);
              return v === undefined || v === '' ? { range: r } : { range: r, values: [[v]] };
            }),
          });
        }
        if (m[2] === 'batchUpdate') {
          for (const d of body.data || []) {
            const p = parseRange(d.range);
            const t = (book.tabs[p.tab] ||= []);
            while (t.length <= p.row!) t.push([]);
            const row = t[p.row!];
            while (row.length <= p.col!) row.push('');
            row[p.col!] = d.values[0][0];
          }
          return send(res, 200, { totalUpdatedCells: (body.data || []).length });
        }
        const rangeStr = decodeURIComponent(m[3]!);
        if (rangeStr.endsWith(':append')) {
          const p = parseRange(rangeStr.slice(0, -':append'.length));
          if (!book.tabs[p.tab]) return send(res, 400, { error: { message: `Unable to parse range: ${p.tab}` } });
          book.tabs[p.tab].push(...(body.values || []));
          return send(res, 200, { updates: { updatedRows: (body.values || []).length } });
        }
        const p = parseRange(rangeStr);
        if (!book.tabs[p.tab]) return send(res, 400, { error: { message: `Unable to parse range: ${p.tab}` } });
        return send(res, 200, { range: rangeStr, majorDimension: 'ROWS', values: book.tabs[p.tab].map((r) => r.map((c) => fmt(c))) });
      } catch (e) {
        send(res, 500, { error: { message: (e as Error).message } });
      }
    });
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}
