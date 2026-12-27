import 'server-only';
import { execute, query } from '../db';
import { dhakaToday } from '../dates';

/**
 * Website visitors, counted by the site itself. A page is counted when a real browser opens it and runs the page:
 * search engines and other bots, and anyone signed in to the ERP, are left out. Nothing here is estimated.
 */

const BOT = /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|facebookexternalhit|whatsapp\/|telegram|monitor|uptime|curl|wget|python|axios|node-fetch|go-http|java\/|scrapy|phantom|selenium|puppeteer|playwright/i;
export const isBot = (ua: string) => ua.length < 20 || BOT.test(ua);

export function deviceOf(ua: string): { device: string; browser: string; os: string } {
  const device = /iPad|Tablet|PlayBook|Silk|Android(?!.*Mobile)/i.test(ua) ? 'tablet' : /Mobi|iPhone|iPod|Android/i.test(ua) ? 'phone' : 'computer';
  const browser = /FBAN|FBAV|FB_IAB/.test(ua) ? 'Facebook app' : /Instagram/.test(ua) ? 'Instagram app' : /musical_ly|TikTok|BytedanceWebview/i.test(ua) ? 'TikTok app' : /Edg/.test(ua) ? 'Edge' : /OPR|Opera/.test(ua) ? 'Opera'
    : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /UCBrowser/.test(ua) ? 'UC Browser' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'Other';
  const os = /Windows/.test(ua) ? 'Windows' : /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac OS X|Macintosh/.test(ua) ? 'macOS' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : 'Other';
  return { device, browser, os };
}

const NAMES: [RegExp, string][] = [
  [/(^|\.)google\./, 'Google'], [/(^|\.)bing\.com$/, 'Bing'], [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, 'Facebook'], [/(^|\.)instagram\.com$/, 'Instagram'], [/(^|\.)(youtube\.com|youtu\.be)$/, 'YouTube'],
  [/(^|\.)tiktok\.com$/, 'TikTok'], [/(^|\.)(wa\.me|whatsapp\.com)$/, 'WhatsApp'], [/(^|\.)(messenger\.com|m\.me)$/, 'Messenger'], [/(^|\.)(t\.co|twitter\.com|x\.com)$/, 'X (Twitter)'], [/(^|\.)linkedin\.com$/, 'LinkedIn'],
  [/(^|\.)yahoo\./, 'Yahoo'], [/(^|\.)duckduckgo\.com$/, 'DuckDuckGo'], [/(^|\.)chatgpt\.com$/, 'ChatGPT'],
];
/** "Google", "Facebook", another site's address, a campaign name, or "Direct". */
export function sourceOf(referrer: string, utm: string, host: string, browser: string): string {
  const u = utm.trim().toLowerCase().replace(/[^\p{L}\p{N} ._-]/gu, '').slice(0, 60);
  if (u) return ({ fb: 'Facebook', facebook: 'Facebook', ig: 'Instagram', instagram: 'Instagram', google: 'Google', youtube: 'YouTube', tiktok: 'TikTok', whatsapp: 'WhatsApp' } as Record<string, string>)[u] || u;
  let h = '';
  try { h = new URL(referrer).hostname.toLowerCase().replace(/^www\./, ''); } catch { /* none */ }
  if (h && h !== host.split(':')[0].toLowerCase().replace(/^www\./, '')) return NAMES.find(([re]) => re.test(h))?.[1] || h.slice(0, 80);
  // Apps often hide the address they came from, but the browser inside them says which app it is.
  return browser.endsWith(' app') ? browser.replace(' app', '') : 'Direct';
}

/** The page without language, query or private links (a booking link must never show up in a report). */
export function cleanPath(raw: string): { path: string; locale: 'bn' | 'en' } | null {
  let p = String(raw || '').split(/[?#]/)[0];
  try { p = decodeURIComponent(p); } catch { return null; }
  if (!p.startsWith('/') || /[\u0000-\u001f<>"\\]/.test(p) || /^\/(erp|api|_next|uploads)(\/|$)/.test(p)) return null;
  const locale = p === '/bn' || p.startsWith('/bn/') ? 'bn' : 'en';
  if (locale === 'bn') p = p.slice(3) || '/';
  p = p.replace(/\/[a-f0-9]{24,}(?=\/|$)/gi, '/…').replace(/(.)\/+$/, '$1');
  return { path: p.slice(0, 255), locale };
}

export const openView = async (v: { key: string; visitor: string; path: string; locale: string; source: string; device: string; browser: string; os: string; ip: string }) => {
  await execute('UPDATE site_visits SET ended = 1 WHERE visitor = ? AND ended = 0 AND created_at > NOW() - INTERVAL 1 DAY', [v.visitor]);
  const [{ n }] = await query<{ n: number }>('SELECT COUNT(*) AS n FROM site_visits WHERE visitor = ? AND last_seen_at > NOW() - INTERVAL 30 MINUTE', [v.visitor]);
  const entry = Number(n) ? 0 : 1;
  await execute('INSERT IGNORE INTO site_visits (view_key, visitor, entry, path, locale, source, device, browser, os, ip) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [v.key, v.visitor, entry, v.path, v.locale, entry ? v.source : null, v.device, v.browser, v.os, v.ip]);
  // Two years are kept.
  if (Math.random() < 0.002) await execute('DELETE FROM site_visits WHERE created_at < NOW() - INTERVAL 2 YEAR LIMIT 5000');
};
export const beatView = (key: string, ended: boolean) => execute('UPDATE site_visits SET last_seen_at = NOW(), ended = ? WHERE view_key = ? AND created_at > NOW() - INTERVAL 1 DAY', [ended ? 1 : 0, key]);

// ---------------------------------------------------------------- reading

const addDays = (day: string, n: number) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5) + 1;
export const PRESETS = [['today', 'Today'], ['yesterday', 'Yesterday'], ['7d', 'Last 7 days'], ['30d', 'Last 30 days'], ['month', 'This month'], ['lastmonth', 'Last month'], ['year', 'This year'], ['1y', 'Last 12 months']] as const;
export type Range = { key: string; from: string; to: string; prevFrom: string; prevTo: string; unit: 'hour' | 'day' | 'month' };

export function rangeOf(sp: { r?: string; from?: string; to?: string }, fallback = '30d'): Range {
  const today = dhakaToday();
  const ok = (d?: string) => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
  let key = sp.r || '', from = today, to = today;
  if (ok(sp.from) || ok(sp.to)) {
    key = 'custom';
    from = ok(sp.from) ? sp.from! : sp.to!; to = ok(sp.to) ? sp.to! : today;
    if (from > to) [from, to] = [to, from];
    if (to > today) to = today;
    if (from > to) from = to;
    if (days(from, to) > 1100) from = addDays(to, -1099);
  } else {
    if (!PRESETS.some(([k]) => k === key)) key = fallback;
    if (key === 'yesterday') from = to = addDays(today, -1);
    if (key === '7d') from = addDays(today, -6);
    if (key === '30d') from = addDays(today, -29);
    if (key === 'month') from = `${today.slice(0, 7)}-01`;
    if (key === 'lastmonth') { to = addDays(`${today.slice(0, 7)}-01`, -1); from = `${to.slice(0, 7)}-01`; }
    if (key === 'year') from = `${today.slice(0, 4)}-01-01`;
    if (key === '1y') from = addDays(today, -364);
  }
  const n = days(from, to);
  return { key, from, to, prevFrom: addDays(from, -n), prevTo: addDays(from, -1), unit: n === 1 ? 'hour' : n > 92 ? 'month' : 'day' };
}
const span = (from: string, to: string) => [`${from} 00:00:00`, `${addDays(to, 1)} 00:00:00`];

export type Totals = { visitors: number; views: number; visits: number; seconds: number };
export async function totals(from: string, to: string): Promise<Totals> {
  const [r] = await query<Record<string, string>>(
    `SELECT COUNT(DISTINCT visitor) AS visitors, COUNT(*) AS views, COALESCE(SUM(entry), 0) AS visits,
            COALESCE(SUM(LEAST(TIMESTAMPDIFF(SECOND, created_at, last_seen_at), 1800)), 0) AS seconds
       FROM site_visits WHERE created_at >= ? AND created_at < ?`, span(from, to));
  return { visitors: Number(r.visitors), views: Number(r.views), visits: Number(r.visits), seconds: Number(r.seconds) };
}

export type Point = { key: string; label: string; visitors: number; views: number };
export async function series(from: string, to: string, unit: Range['unit']): Promise<Point[]> {
  const fmt = unit === 'hour' ? '%H' : unit === 'month' ? '%Y-%m' : '%Y-%m-%d';
  const rows = await query<{ k: string; visitors: number; views: number }>(
    `SELECT DATE_FORMAT(created_at, '${fmt}') AS k, COUNT(DISTINCT visitor) AS visitors, COUNT(*) AS views FROM site_visits WHERE created_at >= ? AND created_at < ? GROUP BY k`, span(from, to));
  const m = new Map(rows.map((r) => [r.k, r]));
  const at = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { ...o, timeZone: 'UTC' });
  const keys: [string, string][] = [];
  if (unit === 'hour') for (let h = 0; h < 24; h++) keys.push([String(h).padStart(2, '0'), `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`]);
  else if (unit === 'day') for (let d = from; d <= to; d = addDays(d, 1)) keys.push([d, at(d, { weekday: 'short', day: 'numeric', month: 'short' })]);
  else for (let d = `${from.slice(0, 7)}-01`; d <= to; d = `${addDays(d, 32).slice(0, 7)}-01`) keys.push([d.slice(0, 7), at(d, { month: 'short', year: 'numeric' })]);
  return keys.map(([key, label]) => ({ key, label, visitors: Number(m.get(key)?.visitors || 0), views: Number(m.get(key)?.views || 0) }));
}

/** One row per day in the range, newest first. */
export async function dayRows(from: string, to: string) {
  const rows = await query<{ d: string; visitors: string; views: string; visits: string; ips: string }>(
    `SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS d, COUNT(DISTINCT visitor) AS visitors, COUNT(*) AS views, SUM(entry) AS visits, COUNT(DISTINCT ip) AS ips
       FROM site_visits WHERE created_at >= ? AND created_at < ? GROUP BY d ORDER BY d DESC`, span(from, to));
  return rows.map((r) => ({ d: r.d, visitors: Number(r.visitors), views: Number(r.views), visits: Number(r.visits), ips: Number(r.ips) }));
}

export type Slice = { name: string; visitors: number; views: number };
const slice = (col: string, from: string, to: string, limit: number, extra = '') =>
  query<Slice>(`SELECT ${col} AS name, COUNT(DISTINCT visitor) AS visitors, COUNT(*) AS views FROM site_visits WHERE created_at >= ? AND created_at < ? ${extra} GROUP BY ${col} ORDER BY visitors DESC, views DESC LIMIT ${limit}`, span(from, to))
    .then((r) => r.map((x) => ({ name: x.name || 'Unknown', visitors: Number(x.visitors), views: Number(x.views) })));
export const breakdown = async (from: string, to: string) => {
  const [pages, sources, devices, browsers, langs] = await Promise.all([
    slice('path', from, to, 40), slice('source', from, to, 15, 'AND entry = 1'), slice('device', from, to, 5), slice('browser', from, to, 8), slice('locale', from, to, 2),
  ]);
  return { pages, sources, devices, browsers, langs };
};

export type VisitorRow = { visitor: string; ip: string; first_at: string; last_at: string; views: number; visits: number; pages: number; device: string; browser: string; os: string; source: string | null; last_path: string };
export async function visitorRows(from: string, to: string, q: string, page: number, per: number): Promise<{ rows: VisitorRow[]; total: number }> {
  const s = q.trim().slice(0, 60);
  const like = `%${s.replace(/[%_\\]/g, '\\$&')}%`;
  const w = `created_at >= ? AND created_at < ?${s ? ' AND (ip LIKE ? OR visitor = ? OR path LIKE ?)' : ''}`;
  const args = [...span(from, to), ...(s ? [like, s, like] : [])];
  const [{ n }] = await query<{ n: number }>(`SELECT COUNT(DISTINCT visitor) AS n FROM site_visits WHERE ${w}`, args);
  const rows = await query<VisitorRow>(
    `SELECT g.*, l.ip, l.device, l.browser, l.os, l.path AS last_path,
            (SELECT source FROM site_visits e WHERE e.visitor = g.visitor AND e.entry = 1 AND e.id <= g.last_id ORDER BY e.id DESC LIMIT 1) AS source
       FROM (SELECT visitor, MAX(id) AS last_id, MIN(created_at) AS first_at, MAX(last_seen_at) AS last_at, COUNT(*) AS views, SUM(entry) AS visits, COUNT(DISTINCT path) AS pages
               FROM site_visits WHERE ${w} GROUP BY visitor ORDER BY last_id DESC LIMIT ${per} OFFSET ${(page - 1) * per}) g
       JOIN site_visits l ON l.id = g.last_id ORDER BY g.last_id DESC`, args);
  return { rows, total: Number(n) };
}
export const journey = (visitor: string) =>
  query<{ id: number; path: string; locale: string; source: string | null; entry: number; ip: string; device: string; browser: string; os: string; created_at: string; seconds: number }>(
    'SELECT id, path, locale, source, entry, ip, device, browser, os, created_at, LEAST(TIMESTAMPDIFF(SECOND, created_at, last_seen_at), 1800) AS seconds FROM site_visits WHERE visitor = ? ORDER BY id DESC LIMIT 200', [visitor]);

export type LiveRow = { visitor: string; ip: string; path: string; device: string; browser: string; source: string | null; seconds: number };
/** People on the site right now: their page is open and in front (it reports every 25 seconds). */
export async function liveNow() {
  const rows = await query<LiveRow>(
    `SELECT v.visitor, v.ip, v.path, v.device, v.browser, TIMESTAMPDIFF(SECOND, v.created_at, NOW()) AS seconds,
            (SELECT source FROM site_visits e WHERE e.visitor = v.visitor AND e.entry = 1 ORDER BY e.id DESC LIMIT 1) AS source
       FROM site_visits v JOIN (SELECT MAX(id) AS id FROM site_visits WHERE last_seen_at > NOW() - INTERVAL 60 SECOND AND ended = 0 GROUP BY visitor) m ON m.id = v.id ORDER BY v.id DESC LIMIT 500`);
  const names = await pageNames(rows.map((r) => r.path));
  const pages = new Map<string, number>();
  for (const r of rows) pages.set(r.path, (pages.get(r.path) || 0) + 1);
  return {
    count: rows.length,
    pages: [...pages].sort((a, b) => b[1] - a[1]).map(([path, n]) => ({ path, name: names(path), n })),
    people: rows.slice(0, 60).map((r) => ({ ...r, name: names(r.path), seconds: Number(r.seconds) })),
  };
}

export const firstDay = async () => (await query<{ d: string | null }>("SELECT DATE_FORMAT(MIN(created_at), '%Y-%m-%d') AS d FROM site_visits"))[0]?.d || null;

const STATIC: Record<string, string> = {
  '/': 'Homepage', '/tours': 'All tours', '/international-tours': 'International tours', '/domestic-tours': 'Domestic tours', '/offbeat-tours': 'Offbeat tours', '/privacy-policy': 'Privacy policy', '/terms': 'Terms', '/resorts': 'Resorts', '/houseboats': 'Houseboats', '/visa': 'Visa services', '/events': 'Events', '/blog': 'Blog', '/offers': 'Offers',
  '/book': 'Booking form', '/plan-trip': 'Plan my trip', '/contact': 'Contact', '/about': 'About', '/gallery': 'Gallery', '/faq': 'FAQ', '/destinations': 'Destinations', '/memories': 'Guest memories', '/track': 'Find my booking', '/search': 'Search',
  '/booking/…': 'A guest’s booking page', '/booking/…/pay': 'Payment page', '/plan/…': 'Tour plan link',
};
/** Readable names for the addresses in a report: "/tours/sajek" becomes the tour's title. */
export async function pageNames(paths: string[]): Promise<(p: string) => string> {
  const want = (re: RegExp) => [...new Set(paths.map((p) => re.exec(p)?.[1]).filter((x): x is string => !!x))].slice(0, 200);
  const map = new Map<string, string>();
  const load = async (prefix: string[], re: RegExp, sql: string) => {
    const slugs = want(re);
    if (!slugs.length) return;
    const rows = await query<{ slug: string; title: string }>(sql.replace('??', slugs.map(() => '?').join(',')), slugs).catch(() => []);
    for (const r of rows) for (const x of prefix) map.set(`${x}${r.slug}`, r.title);
  };
  await Promise.all([
    load(['/tours/'], /^\/tours\/([^/]+)$/, 'SELECT slug, COALESCE(NULLIF(title_en, \'\'), title_bn) AS title FROM tours WHERE slug IN (??)'),
    load(['/events/'], /^\/events\/([^/]+)$/, 'SELECT slug, COALESCE(NULLIF(title_en, \'\'), title_bn) AS title FROM events WHERE slug IN (??)'),
    load(['/blog/'], /^\/blog\/([^/]+)$/, 'SELECT slug, COALESCE(NULLIF(title_en, \'\'), title_bn) AS title FROM blog_posts WHERE slug IN (??)'),
    load(['/resorts/', '/houseboats/'], /^\/(?:resorts|houseboats)\/([^/]+)$/, 'SELECT slug, COALESCE(NULLIF(name_en, \'\'), name_bn) AS title FROM properties WHERE slug IN (??)'),
  ]);
  return (p) => map.get(p) || STATIC[p] || p;
}

/** Bookings and enquiries guests made on the website themselves, for the same days. */
export async function resultsIn(from: string, to: string) {
  const [r] = await query<{ b: number; e: number; d: number }>(
    `SELECT (SELECT COUNT(*) FROM bookings WHERE source IN ('website','ai_assistant') AND awaiting_payment = 0 AND created_at >= ? AND created_at < ?) AS b,
            (SELECT COUNT(*) FROM enquiries WHERE source = 'website' AND created_at >= ? AND created_at < ?) AS e,
            (SELECT COUNT(*) FROM tour_requests WHERE source = 'website' AND created_at >= ? AND created_at < ?) AS d`, [...span(from, to), ...span(from, to), ...span(from, to)]);
  return { bookings: Number(r.b), enquiries: Number(r.e) + Number(r.d) };
}
