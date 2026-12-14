import http from 'node:http';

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
          const tab = Object.values(b.tabs)[Number(url.searchParams.get('gid') || 0)];
          if (!tab) { res.writeHead(400, { 'Content-Type': 'text/html' }); return res.end('bad gid'); }
          const esc = (v: Cell) => { const t = String(v ?? ''); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
          res.writeHead(200, { 'Content-Type': 'text/csv' });
          return res.end(tab.map((r) => r.map(esc).join(',')).join('\n'));
        }
        const authed = req.headers.authorization === 'Bearer mock-token' || url.searchParams.get('key');
        if (!authed) return send(res, 401, { error: { message: 'unauthenticated' } });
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
              const v = p.row === null ? undefined : fmt(book.tabs[p.tab]?.[p.row]?.[p.col!]);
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
