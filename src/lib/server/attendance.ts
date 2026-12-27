import 'server-only';
import { execute, query, queryOne } from '../db';
import { getSettings } from '../repos/content';
import { HttpError } from './api';

/**
 * Staff attendance: each person taps "I'm in" when they reach the office and "Leaving" when they go.
 * One row per person per day, in Bangladesh time. Days with no row on a working day count as absent.
 */
/** 'outside' = clocked in away from the office: shown in red and not counted as attendance. */
export type AttStatus = 'present' | 'late' | 'half_day' | 'leave' | 'absent' | 'outside';
export type AttRow = { id: number; user_id: number; day: string; check_in: string; check_out: string | null; status: AttStatus; note: string | null;
  in_distance: number | null; in_range: number | null; out_distance: number | null; out_range: number | null; auto_out: number; outside_since: string | null; last_distance: number | null };
export const ATT_STATUSES: AttStatus[] = ['present', 'late', 'half_day', 'leave', 'absent', 'outside'];

/** Bangladesh local time as 'YYYY-MM-DD HH:MM:SS'. */
export const dhakaNow = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 19).replace('T', ' ');

export async function officeRules() {
  const o = ((await getSettings()) as { office?: { office_start?: string; late_grace?: string; weekly_off?: string } }).office || {};
  const start = /^\d{1,2}:\d{2}$/.test(o.office_start || '') ? o.office_start! : '10:00';
  const grace = Number.isFinite(Number(o.late_grace)) && o.late_grace !== '' && o.late_grace !== undefined ? Number(o.late_grace) : 15;
  const off: Record<string, number[]> = { fri: [5], fri_sat: [5, 6], sat: [6], sun: [0], none: [] };
  return { start, grace, offDays: off[o.weekly_off || 'fri'] ?? [5] };
}

export type Pos = { lat: number; lng: number; accuracy: number };
export type Office = { lat: number; lng: number; radius: number };
/** Minutes a person may be away from the office before the system clocks them out. */
export const OUTSIDE_LIMIT = 60;

/** Where the office is. Null until an admin sets it: then attendance works without a location check. */
export async function officePlace(): Promise<Office | null> {
  const row = await queryOne<{ setting_value: string }>("SELECT setting_value FROM settings WHERE setting_key = 'office'");
  let o: Record<string, unknown> = {};
  try { o = JSON.parse(row?.setting_value || '{}'); } catch { /* not set */ }
  const lat = Number(o.lat), lng = Number(o.lng), radius = Number(o.radius);
  if (o.lat === undefined || o.lat === null || o.lat === '' || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng, radius: radius >= 30 && radius <= 5000 ? radius : 150 };
}

export async function setOfficePlace(p: Office | null) {
  const row = await queryOne<{ setting_value: string }>("SELECT setting_value FROM settings WHERE setting_key = 'office'");
  let o: Record<string, unknown> = {};
  try { o = JSON.parse(row?.setting_value || '{}'); } catch { /* start fresh */ }
  if (p) Object.assign(o, p); else { delete o.lat; delete o.lng; delete o.radius; }
  await execute("INSERT INTO settings (setting_key, setting_value) VALUES ('office', ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)", [JSON.stringify(o)]);
}

/** Metres between two points. */
export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return Math.round(12742000 * Math.asin(Math.sqrt(h)));
}

/** A GPS reading is never exact: up to 50 m of its own error margin is given to the person. */
function where(office: Office, pos: Pos) {
  const distance = distanceM(office, pos);
  return { distance, inside: distance - Math.min(50, pos.accuracy) <= office.radius };
}

export function readPos(v: unknown): Pos | null {
  const p = v as Record<string, unknown> | null;
  if (!p || typeof p !== 'object') return null;
  const lat = Number(p.lat), lng = Number(p.lng), accuracy = Number(p.accuracy);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng, accuracy: Number.isFinite(accuracy) && accuracy >= 0 ? accuracy : 9999 };
}

function needPos(pos: Pos | null): Pos {
  if (!pos) throw new HttpError(422, 'Turn on location for this site and try again. Attendance needs your location.');
  if (pos.accuracy > 500) throw new HttpError(422, `Your location is not exact enough (about ${Math.round(pos.accuracy)} m). Turn on GPS or Wi-Fi, or use your phone.`);
  return pos;
}

const COLS = 'check_in, check_out, status, note, in_distance, in_range, out_distance, out_range, auto_out, outside_since, last_distance';
const minutesOf = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

export async function today(userId: number) {
  return queryOne<AttRow>("SELECT id, user_id, DATE_FORMAT(day, '%Y-%m-%d') AS day, " + COLS + ' FROM attendance WHERE user_id = ? AND day = ?', [userId, dhakaNow().slice(0, 10)]);
}

export async function checkIn(userId: number, ip: string | null, posIn: Pos | null = null) {
  const now = dhakaNow();
  const day = now.slice(0, 10);
  const { start, grace } = await officeRules();
  const counted: AttStatus = minutesOf(now.slice(11, 16)) > minutesOf(start) + grace ? 'late' : 'present';
  const office = await officePlace();
  if (!office) {
    const res = await execute('INSERT IGNORE INTO attendance (user_id, day, check_in, status, ip) VALUES (?, ?, ?, ?, ?)', [userId, day, now, counted, ip]);
    if (!res.affectedRows) throw new HttpError(409, 'You already checked in today.');
    return today(userId);
  }
  const pos = needPos(posIn);
  const w = where(office, pos);
  const status = w.inside ? counted : 'outside';
  const res = await execute(
    'INSERT IGNORE INTO attendance (user_id, day, check_in, status, ip, in_lat, in_lng, in_distance, in_range, last_seen_at, last_distance) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [userId, day, now, status, ip, pos.lat, pos.lng, w.distance, w.inside ? 1 : 0, now, w.distance]);
  if (res.affectedRows) return today(userId);
  const row = (await today(userId))!;
  if (!w.inside) throw new HttpError(409, `You are outside the office range (${w.distance} m away). Come to the office to clock in.`);
  if (row.status === 'outside') {
    // Clocked in elsewhere before, now at the office: the day counts from this moment.
    await execute(`UPDATE attendance SET check_in = ?, status = ?, in_lat = ?, in_lng = ?, in_distance = ?, in_range = 1, check_out = NULL, out_lat = NULL, out_lng = NULL, out_distance = NULL, out_range = NULL,
      auto_out = 0, outside_since = NULL, last_seen_at = ?, last_distance = ?, note = ? WHERE id = ?`,
    [now, status, pos.lat, pos.lng, w.distance, now, w.distance, `First clocked in outside at ${row.check_in.slice(11, 16)} (${row.in_distance ?? '?'} m away)`, row.id]);
    return today(userId);
  }
  if (row.check_out && (Number(row.auto_out) || Number(row.out_range) === 0)) {
    // Back at the office after leaving: the day goes on, and the break stays in the note.
    await execute(`UPDATE attendance SET check_out = NULL, out_lat = NULL, out_lng = NULL, out_distance = NULL, out_range = NULL, auto_out = 0, outside_since = NULL, last_seen_at = ?, last_distance = ?,
      note = LEFT(CONCAT_WS('; ', NULLIF(note, ''), ?), 255) WHERE id = ?`, [now, w.distance, `Away ${row.check_out.slice(11, 16)} to ${now.slice(11, 16)}`, row.id]);
    return today(userId);
  }
  throw new HttpError(409, row.check_out ? 'You already finished today.' : 'You already checked in today.');
}

export async function checkOut(userId: number, posIn: Pos | null = null) {
  const row = await today(userId);
  if (!row) throw new HttpError(409, 'Check in first.');
  if (row.check_out) throw new HttpError(409, 'You already clocked out today.');
  const office = await officePlace();
  if (!office) {
    await execute('UPDATE attendance SET check_out = ? WHERE id = ?', [dhakaNow(), row.id]);
    return today(userId);
  }
  const pos = needPos(posIn);
  const w = where(office, pos);
  await execute('UPDATE attendance SET check_out = ?, out_lat = ?, out_lng = ?, out_distance = ?, out_range = ?, outside_since = NULL, last_distance = ? WHERE id = ? AND check_out IS NULL',
    [dhakaNow(), pos.lat, pos.lng, w.distance, w.inside ? 1 : 0, w.distance, row.id]);
  return today(userId);
}

const minusLimit = () => new Date(Date.now() + 6 * 3600_000 - OUTSIDE_LIMIT * 60_000).toISOString().slice(0, 19).replace('T', ' ');

/** Clocks out everyone who left the office range more than an hour ago, at the time they left. */
export async function closeOutside(userId?: number): Promise<number> {
  const r = await execute(
    `UPDATE attendance SET check_out = outside_since, auto_out = 1, out_range = 0, out_distance = last_distance
      WHERE check_out IS NULL AND outside_since IS NOT NULL AND outside_since <= ? AND status IN ('present','late','half_day')${userId ? ' AND user_id = ?' : ''}`, [minusLimit(), ...(userId ? [userId] : [])]);
  return r.affectedRows;
}

/** The ERP reports where a clocked-in person is every few minutes while it is open. */
export async function ping(userId: number, pos: Pos | null): Promise<{ on: boolean; inside?: boolean; closed?: boolean }> {
  const office = await officePlace();
  const row = await today(userId);
  if (!office || !row || row.check_out || row.status === 'outside') return { on: false };
  if (!pos || pos.accuracy > 500) return { on: true };
  const w = where(office, pos);
  const now = dhakaNow();
  await execute(`UPDATE attendance SET last_seen_at = ?, last_distance = ?, outside_since = ${w.inside ? 'NULL' : 'COALESCE(outside_since, ?)'} WHERE id = ? AND check_out IS NULL`,
    [now, w.distance, ...(w.inside ? [] : [now]), row.id]);
  const closed = !w.inside && (await closeOutside(userId)) > 0;
  return { on: !closed, inside: w.inside, closed };
}

/** Whether the ERP should keep checking this person's place right now. */
export async function watchingLocation(userId: number): Promise<boolean> {
  try {
    const row = await today(userId);
    return !!row && !row.check_out && ['present', 'late', 'half_day'].includes(row.status) && !!(await officePlace());
  } catch { return false; }
}

const COORD = '(-?\\d{1,2}\\.\\d{3,})';
const PATTERNS = [new RegExp(`!3d${COORD}!4d(-?\\d{1,3}\\.\\d{3,})`), new RegExp(`[?&](?:q|ll|query|destination|center)=(?:loc:)?${COORD}(?:,|%2C)\\s*\\+?(-?\\d{1,3}\\.\\d{3,})`, 'i'), new RegExp(`@${COORD},(-?\\d{1,3}\\.\\d{3,})`), new RegExp(`/${COORD},\\s*\\+?(-?\\d{1,3}\\.\\d{3,})`), new RegExp(`^\\s*${COORD}\\s*[, ]\\s*(-?\\d{1,3}\\.\\d{3,})\\s*$`)];
const coordsIn = (v: string) => { for (const p of PATTERNS) { const m = p.exec(v); if (m) return { lat: Number(m[1]), lng: Number(m[2]) }; } return null; };
const MAP_HOST = /^(maps\.app\.goo\.gl|goo\.gl|maps\.google\.com|(www\.)?google\.com(\.bd)?)$/;

/** "23.7298, 90.4126" or a Google Maps link. Short share links are followed, on Google's own hosts only. */
export async function coordsFrom(input: string): Promise<{ lat: number; lng: number } | null> {
  let v = input.trim();
  for (let hop = 0; hop < 5; hop++) {
    const c = coordsIn(v);
    if (c) return c;
    let u: URL;
    try { u = new URL(v); } catch { return null; }
    if (u.protocol !== 'https:' || u.port || !MAP_HOST.test(u.hostname)) return null;
    const res = await fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(8000) }).catch(() => null);
    const next = res?.headers.get('location');
    await res?.body?.cancel().catch(() => {});
    if (!next) return null;
    v = decodeURIComponent(new URL(next, u).toString());
  }
  return null;
}

export type MonthReport = {
  month: string; days: string[]; workDays: string[];
  people: { id: number; name: string; job_title: string | null; joined: string; rows: Record<string, AttRow>; present: number; late: number; half: number; leave: number; absent: number; outside: number }[];
};

/** Month grid for everyone (or one person): status per day and totals. Absent = working day up to today with no row. */
export async function monthReport(month: string, userId?: number): Promise<MonthReport> {
  if (!/^\d{4}-\d{2}$/.test(month)) throw new HttpError(422, 'Invalid month');
  const { offDays } = await officeRules();
  const len = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  const days = Array.from({ length: len }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
  const todayStr = dhakaNow().slice(0, 10);
  const workDays = days.filter((d) => d <= todayStr && !offDays.includes(new Date(`${d}T00:00:00Z`).getUTCDay()));
  const people = await query<{ id: number; name: string; job_title: string | null; created_at: string }>(
    `SELECT id, name, job_title, DATE_FORMAT(created_at, '%Y-%m-%d') AS created_at FROM users WHERE is_active = 1${userId ? ' AND id = ?' : ''} ORDER BY name`, userId ? [userId] : []);
  const rows = await query<AttRow>(
    `SELECT id, user_id, DATE_FORMAT(day, '%Y-%m-%d') AS day, DATE_FORMAT(check_in, '%Y-%m-%d %H:%i') AS check_in, DATE_FORMAT(check_out, '%Y-%m-%d %H:%i') AS check_out, status, note,
            in_distance, in_range, out_distance, out_range, auto_out, outside_since, last_distance
       FROM attendance WHERE day BETWEEN ? AND ?${userId ? ' AND user_id = ?' : ''}`, [days[0], days[len - 1], ...(userId ? [userId] : [])]);
  return {
    month, days, workDays,
    people: people.map((p) => {
      const mine: Record<string, AttRow> = {};
      for (const r of rows) if (r.user_id === p.id) mine[r.day] = r;
      const count = (s: AttStatus) => Object.values(mine).filter((r) => r.status === s).length;
      // Days before the person joined are not absences.
      const absent = workDays.filter((d) => d >= p.created_at && (!mine[d] || mine[d].status === 'absent')).length;
      return { id: p.id, name: p.name, job_title: p.job_title, joined: p.created_at, rows: mine, present: count('present'), late: count('late'), half: count('half_day'), leave: count('leave'), absent, outside: count('outside') };
    }),
  };
}

/** Admins correct a day: mark leave or absent, fix times, add a note. */
export async function setDay(userId: number, day: string, d: { status: AttStatus; check_in?: string | null; check_out?: string | null; note?: string | null }, editor: number) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new HttpError(422, 'Invalid day');
  if (!ATT_STATUSES.includes(d.status)) throw new HttpError(422, 'Invalid status');
  const t = (v?: string | null) => (v && /^\d{1,2}:\d{2}$/.test(v) ? `${day} ${v.padStart(5, '0')}:00` : null);
  const ci = t(d.check_in) || `${day} 00:00:00`;
  await execute(
    `INSERT INTO attendance (user_id, day, check_in, check_out, status, note, edited_by) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE check_in = VALUES(check_in), check_out = VALUES(check_out), status = VALUES(status), note = VALUES(note), auto_out = 0, outside_since = NULL, edited_by = VALUES(edited_by)`,
    [userId, day, ci, t(d.check_out), d.status, d.note ? String(d.note).slice(0, 255) : null, editor]);
}

export async function clearDay(userId: number, day: string) {
  await execute('DELETE FROM attendance WHERE user_id = ? AND day = ?', [userId, day]);
}
