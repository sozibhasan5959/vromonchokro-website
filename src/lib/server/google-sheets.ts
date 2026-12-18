import 'server-only';
import crypto from 'node:crypto';
import { execute, queryOne } from '../db';
import { encryptionStatus, open, seal } from './secret-box';
import { readXlsx, type XlsxTab } from '../xlsx-read';

/**
 * Minimal Google Sheets client (REST, no SDK).
 *
 * Credentials, in this order:
 *  1. GOOGLE_SERVICE_ACCOUNT_JSON env (raw JSON or base64) — recommended on the server.
 *  2. A service account key saved in ERP > Availability > Google connection (encrypted in app_secrets).
 *  3. GOOGLE_SHEETS_API_KEY env or a saved API key: read-only, and only for sheets shared as
 *     "Anyone with the link can view".
 * A service account can read any sheet shared with its email (Viewer) and write to sheets where it is Editor.
 */

const API = () => (process.env.SHEETS_API_BASE || 'https://sheets.googleapis.com').replace(/\/$/, '');
const TOKEN_URL = () => process.env.GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/spreadsheets';
const DOCS = () => (process.env.SHEETS_PUBLIC_BASE || 'https://docs.google.com').replace(/\/$/, '');

type ServiceAccount = { client_email: string; private_key: string };
type Creds = { kind: 'service_account'; sa: ServiceAccount } | { kind: 'api_key'; key: string };

export class SheetsError extends Error {
  constructor(message: string, public status = 0) { super(message); }
}

function parseServiceAccount(raw: string): ServiceAccount | null {
  try {
    const txt = raw.trim().startsWith('{') ? raw : Buffer.from(raw.trim(), 'base64').toString('utf8');
    const j = JSON.parse(txt);
    if (typeof j.client_email === 'string' && typeof j.private_key === 'string' && j.private_key.includes('PRIVATE KEY')) return { client_email: j.client_email, private_key: j.private_key };
  } catch { /* invalid */ }
  return null;
}

async function loadCreds(): Promise<Creds | null> {
  const envSa = process.env.GOOGLE_SERVICE_ACCOUNT_JSON ? parseServiceAccount(process.env.GOOGLE_SERVICE_ACCOUNT_JSON) : null;
  if (envSa) return { kind: 'service_account', sa: envSa };
  const row = await queryOne<{ sealed: string }>("SELECT sealed FROM app_secrets WHERE name = 'google_service_account'").catch(() => null);
  const saved = row ? open(row.sealed) : null;
  const sa = saved?.json ? parseServiceAccount(saved.json) : null;
  if (sa) return { kind: 'service_account', sa };
  if (process.env.GOOGLE_SHEETS_API_KEY) return { kind: 'api_key', key: process.env.GOOGLE_SHEETS_API_KEY.trim() };
  const k = await queryOne<{ sealed: string }>("SELECT sealed FROM app_secrets WHERE name = 'google_api_key'").catch(() => null);
  const key = k ? open(k.sealed)?.key : null;
  return key ? { kind: 'api_key', key } : null;
}

/** What the ERP shows about the connection. Never includes a secret. */
export async function connectionInfo(): Promise<{ mode: 'service_account' | 'api_key' | 'none'; email: string | null; fromEnv: boolean; canWrite: boolean; encryption: boolean; keyPresent: boolean; keyLength: number }> {
  const k = encryptionStatus();
  const enc = { encryption: k.ready, keyPresent: k.present, keyLength: k.length };
  const c = await loadCreds();
  const fromEnv = !!(process.env.GOOGLE_SERVICE_ACCOUNT_JSON || process.env.GOOGLE_SHEETS_API_KEY);
  if (!c) return { mode: 'none', email: null, fromEnv: false, canWrite: false, ...enc };
  return c.kind === 'service_account'
    ? { mode: 'service_account', email: c.sa.client_email, fromEnv, canWrite: true, ...enc }
    : { mode: 'api_key', email: null, fromEnv, canWrite: false, ...enc };
}

export async function saveServiceAccount(json: string, userId: number) {
  const sa = parseServiceAccount(json);
  if (!sa) throw new SheetsError('This is not a Google service account key (JSON with client_email and private_key).');
  await execute(
    "INSERT INTO app_secrets (name, sealed, meta, updated_by) VALUES ('google_service_account', ?, ?, ?) ON DUPLICATE KEY UPDATE sealed = VALUES(sealed), meta = VALUES(meta), updated_by = VALUES(updated_by)",
    [seal({ json: JSON.stringify(sa) }), JSON.stringify({ email: sa.client_email }), userId]);
  tokenCache = null;
  return sa.client_email;
}
export async function saveApiKey(key: string, userId: number) {
  if (!/^[A-Za-z0-9_-]{20,80}$/.test(key.trim())) throw new SheetsError('This does not look like a Google API key.');
  await execute(
    "INSERT INTO app_secrets (name, sealed, updated_by) VALUES ('google_api_key', ?, ?) ON DUPLICATE KEY UPDATE sealed = VALUES(sealed), updated_by = VALUES(updated_by)",
    [seal({ key: key.trim() }), userId]);
}
export async function removeCredential(name: 'google_service_account' | 'google_api_key') {
  await execute('DELETE FROM app_secrets WHERE name = ?', [name]);
  tokenCache = null;
}

let tokenCache: { email: string; token: string; exp: number } | null = null;
const b64url = (b: Buffer | string) => Buffer.from(b).toString('base64url');

async function accessToken(sa: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (tokenCache && tokenCache.email === sa.client_email && tokenCache.exp - 60 > now) return tokenCache.token;
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64url(JSON.stringify({ iss: sa.client_email, scope: SCOPE, aud: TOKEN_URL(), iat: now, exp: now + 3600 }));
  const sig = crypto.createSign('RSA-SHA256').update(`${head}.${claim}`).sign(sa.private_key);
  const res = await fetch(TOKEN_URL(), {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${claim}.${b64url(sig)}` }),
    signal: AbortSignal.timeout(15000),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.access_token) throw new SheetsError(`Google sign-in failed (${res.status}): ${j.error_description || j.error || 'check the service account key'}`, res.status);
  tokenCache = { email: sa.client_email, token: j.access_token, exp: now + Number(j.expires_in || 3600) };
  return j.access_token;
}

async function call(path: string, init: { method?: string; body?: unknown; write?: boolean } = {}) {
  const c = await loadCreds();
  if (!c) throw new SheetsError('Google is not connected yet. Add a service account key in ERP > Availability.');
  if (init.write && c.kind !== 'service_account') throw new SheetsError('Writing to a sheet needs a service account with Editor access (an API key can only read).');
  const url = new URL(API() + path);
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (c.kind === 'api_key') url.searchParams.set('key', c.key);
  else headers.Authorization = `Bearer ${await accessToken(c.sa)}`;
  if (init.body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(url, { method: init.method || 'GET', headers, body: init.body !== undefined ? JSON.stringify(init.body) : undefined, signal: AbortSignal.timeout(20000) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = j?.error?.message || res.statusText;
    const hint = res.status === 403 ? (init.write ? ' The service account needs Editor access to this sheet.' : ' Share the sheet with the service account email (Viewer), or set it to "Anyone with the link can view".')
      : res.status === 404 ? ' Check the sheet link and the tab name.' : '';
    throw new SheetsError(`Google Sheets error ${res.status}: ${msg}.${hint}`, res.status);
  }
  return j;
}

/** "https://docs.google.com/spreadsheets/d/<id>/edit#gid=0" or a bare id → id. */
export function spreadsheetIdFrom(input: string): string | null {
  const s = String(input || '').trim();
  const m = s.match(/\/spreadsheets\/d\/([A-Za-z0-9_-]{20,})/) || s.match(/^([A-Za-z0-9_-]{20,})$/);
  return m ? m[1] : null;
}

const quoteTab = (t: string) => `'${t.replace(/'/g, "''")}'`;

/** Tab names. Empty when there is no Google key (link-only sheets do not expose them). */
export async function sheetTitles(spreadsheetId: string): Promise<string[]> {
  if (!(await loadCreds())) return [];
  const j = await call(`/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=sheets.properties.title`);
  return (j.sheets || []).map((s: any) => String(s.properties?.title || '')).filter(Boolean);
}

/** The tab id in a sheet link: ...#gid=123 or ?gid=123. */
export function gidFrom(input: string): string | null {
  return String(input || '').match(/[#?&]gid=(\d{1,12})/)?.[1] ?? null;
}

/** Minimal RFC 4180 CSV parser (quoted fields, "" escapes, line breaks inside quotes). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

/**
 * Read a tab of a sheet shared as "Anyone with the link can view": no Google Cloud setup at all.
 * Values arrive as the sheet shows them (text), which the parser reads, dates included.
 */
export async function readPublicTab(spreadsheetId: string, gid?: string | null): Promise<{ tab: string; values: string[][] }> {
  const res = await fetch(`${DOCS()}/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/export?format=csv&gid=${encodeURIComponent(gid || '0')}`, {
    redirect: 'follow', signal: AbortSignal.timeout(20000), headers: { Accept: 'text/csv' },
  });
  const type = res.headers.get('content-type') || '';
  if (!res.ok || type.includes('text/html')) {
    throw new SheetsError('Could not open the sheet by its link. In Google Sheets press Share > General access > "Anyone with the link" > Viewer, then paste the link again (open the right tab first, so the link ends with its gid).', res.status || 403);
  }
  return { tab: gid && gid !== '0' ? `tab gid ${gid}` : 'first tab', values: parseCsv(await res.text()) };
}

/** Every tab of a sheet shared by link: Google's .xlsx export (one download, real dates as serial numbers). */
export async function readPublicWorkbook(spreadsheetId: string): Promise<XlsxTab[]> {
  const res = await fetch(`${DOCS()}/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/export?format=xlsx`, { redirect: 'follow', signal: AbortSignal.timeout(30000) });
  const type = res.headers.get('content-type') || '';
  if (!res.ok || type.includes('text/html')) {
    throw new SheetsError('Could not open the sheet by its link. In Google Sheets press Share > General access > "Anyone with the link" > Viewer, then paste the link again.', res.status || 403);
  }
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf.length > 25 * 1024 * 1024) throw new SheetsError('The sheet is too large to read (over 25 MB).');
  try { return readXlsx(buf); } catch { throw new SheetsError('Google sent a file that could not be read as a spreadsheet. Try again in a minute.'); }
}

/** Every tab (title + values). Service account first; a sheet not shared with it is read by link. */
export async function readAllTabs(spreadsheetId: string): Promise<{ title: string; values: (string | number | boolean | null)[][] }[]> {
  if (!(await loadCreds())) return readPublicWorkbook(spreadsheetId);
  try {
    const titles = (await sheetTitles(spreadsheetId)).slice(0, 60);
    if (!titles.length) return [];
    const q = titles.map((t) => `ranges=${encodeURIComponent(quoteTab(t))}`).join('&');
    const j = await call(`/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchGet?${q}&valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER&majorDimension=ROWS`);
    return titles.map((title, i) => ({ title, values: (j.valueRanges?.[i]?.values || []) as (string | number)[][] }));
  } catch (e) {
    if (e instanceof SheetsError && (e.status === 403 || e.status === 404)) {
      try { return await readPublicWorkbook(spreadsheetId); } catch { /* report the API error */ }
    }
    throw e;
  }
}

/** All values of a tab. Dates come back as serial numbers when the cells are real dates. */
export async function readTab(spreadsheetId: string, tab?: string | null, opts: { gid?: string | null } = {}): Promise<{ tab: string; values: (string | number)[][] }> {
  // No Google key at all: read by link.
  if (!(await loadCreds())) return readPublicTab(spreadsheetId, opts.gid);
  try {
    return await readTabApi(spreadsheetId, tab, opts.gid);
  } catch (e) {
    // Not shared with our service account, but maybe shared by link.
    if (e instanceof SheetsError && (e.status === 403 || e.status === 404)) {
      try { return await readPublicTab(spreadsheetId, opts.gid); } catch { /* report the API error */ }
    }
    throw e;
  }
}

async function readTabApi(spreadsheetId: string, tab?: string | null, gid?: string | null): Promise<{ tab: string; values: (string | number)[][] }> {
  let name = tab;
  if (!name) {
    // No tab name typed: use the tab the pasted link points at, else the first tab.
    const j = await call(`/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=sheets.properties(sheetId,title)`);
    const tabs = (j.sheets || []).map((s: any) => ({ id: String(s.properties?.sheetId ?? ''), title: String(s.properties?.title || '') })).filter((t: { title: string }) => t.title);
    name = (gid && tabs.find((t: { id: string }) => t.id === gid)?.title) || tabs[0]?.title;
  }
  if (!name) throw new SheetsError('The spreadsheet has no tabs.');
  const j = await call(`/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(quoteTab(name))}?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER&majorDimension=ROWS`);
  return { tab: name, values: (j.values || []) as (string | number)[][] };
}

export function a1(tab: string, row: number, col: number) {
  let c = '', n = col + 1;
  while (n > 0) { const r = (n - 1) % 26; c = String.fromCharCode(65 + r) + c; n = Math.floor((n - 1) / 26); }
  return `${quoteTab(tab)}!${c}${row + 1}`;
}

export async function readCells(spreadsheetId: string, ranges: string[]): Promise<(string | number | undefined)[]> {
  if (!ranges.length) return [];
  const q = ranges.map((r) => `ranges=${encodeURIComponent(r)}`).join('&');
  const j = await call(`/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchGet?${q}&valueRenderOption=FORMATTED_VALUE`);
  return (j.valueRanges || []).map((v: any) => v.values?.[0]?.[0]);
}

export async function writeCells(spreadsheetId: string, data: { range: string; value: string }[]) {
  if (!data.length) return;
  await call(`/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`, {
    method: 'POST', write: true,
    body: { valueInputOption: 'USER_ENTERED', data: data.map((d) => ({ range: d.range, values: [[d.value]] })) },
  });
}

const knownTabs = new Set<string>();
/** Make sure a tab exists (created with a header row when missing). Needs Editor access. */
export async function ensureTab(spreadsheetId: string, tab: string, header: string[]) {
  const k = `${spreadsheetId}/${tab}`;
  if (knownTabs.has(k)) return;
  const titles = await sheetTitles(spreadsheetId);
  if (!titles.includes(tab)) {
    await call(`/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`, { method: 'POST', write: true, body: { requests: [{ addSheet: { properties: { title: tab } } }] } });
    await appendRow(spreadsheetId, tab, header);
  }
  knownTabs.add(k);
}

export async function appendRow(spreadsheetId: string, tab: string, row: (string | number)[]) {
  await call(`/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`${quoteTab(tab)}!A1`)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`, {
    method: 'POST', write: true, body: { values: [row] },
  });
}
