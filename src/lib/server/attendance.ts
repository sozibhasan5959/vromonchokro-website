import 'server-only';
import { execute, query, queryOne } from '../db';
import { getSettings } from '../repos/content';
import { HttpError } from './api';

/**
 * Staff attendance: each person taps "I'm in" when they reach the office and "Leaving" when they go.
 * One row per person per day, in Bangladesh time. Days with no row on a working day count as absent.
 */
export type AttStatus = 'present' | 'late' | 'half_day' | 'leave' | 'absent';
export type AttRow = { id: number; user_id: number; day: string; check_in: string; check_out: string | null; status: AttStatus; note: string | null };
export const ATT_STATUSES: AttStatus[] = ['present', 'late', 'half_day', 'leave', 'absent'];

/** Bangladesh local time as 'YYYY-MM-DD HH:MM:SS'. */
export const dhakaNow = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 19).replace('T', ' ');

export async function officeRules() {
  const o = ((await getSettings()) as { office?: { office_start?: string; late_grace?: string; weekly_off?: string } }).office || {};
  const start = /^\d{1,2}:\d{2}$/.test(o.office_start || '') ? o.office_start! : '10:00';
  const grace = Number.isFinite(Number(o.late_grace)) && o.late_grace !== '' && o.late_grace !== undefined ? Number(o.late_grace) : 15;
  const off: Record<string, number[]> = { fri: [5], fri_sat: [5, 6], sat: [6], sun: [0], none: [] };
  return { start, grace, offDays: off[o.weekly_off || 'fri'] ?? [5] };
}

const minutesOf = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

export async function today(userId: number) {
  return queryOne<AttRow>("SELECT id, user_id, DATE_FORMAT(day, '%Y-%m-%d') AS day, check_in, check_out, status, note FROM attendance WHERE user_id = ? AND day = ?", [userId, dhakaNow().slice(0, 10)]);
}

export async function checkIn(userId: number, ip: string | null) {
  const now = dhakaNow();
  const { start, grace } = await officeRules();
  const late = minutesOf(now.slice(11, 16)) > minutesOf(start) + grace;
  const res = await execute(
    'INSERT IGNORE INTO attendance (user_id, day, check_in, status, ip) VALUES (?, ?, ?, ?, ?)',
    [userId, now.slice(0, 10), now, late ? 'late' : 'present', ip]);
  if (!res.affectedRows) throw new HttpError(409, 'You already checked in today.');
  return today(userId);
}

export async function checkOut(userId: number) {
  const row = await today(userId);
  if (!row) throw new HttpError(409, 'Check in first.');
  await execute('UPDATE attendance SET check_out = ? WHERE id = ?', [dhakaNow(), row.id]);
  return today(userId);
}

export type MonthReport = {
  month: string; days: string[]; workDays: string[];
  people: { id: number; name: string; job_title: string | null; joined: string; rows: Record<string, AttRow>; present: number; late: number; half: number; leave: number; absent: number }[];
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
    `SELECT id, user_id, DATE_FORMAT(day, '%Y-%m-%d') AS day, DATE_FORMAT(check_in, '%Y-%m-%d %H:%i') AS check_in, DATE_FORMAT(check_out, '%Y-%m-%d %H:%i') AS check_out, status, note
       FROM attendance WHERE day BETWEEN ? AND ?${userId ? ' AND user_id = ?' : ''}`, [days[0], days[len - 1], ...(userId ? [userId] : [])]);
  return {
    month, days, workDays,
    people: people.map((p) => {
      const mine: Record<string, AttRow> = {};
      for (const r of rows) if (r.user_id === p.id) mine[r.day] = r;
      const count = (s: AttStatus) => Object.values(mine).filter((r) => r.status === s).length;
      // Days before the person joined are not absences.
      const absent = workDays.filter((d) => d >= p.created_at && (!mine[d] || mine[d].status === 'absent')).length;
      return { id: p.id, name: p.name, job_title: p.job_title, joined: p.created_at, rows: mine, present: count('present'), late: count('late'), half: count('half_day'), leave: count('leave'), absent };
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
     ON DUPLICATE KEY UPDATE check_in = VALUES(check_in), check_out = VALUES(check_out), status = VALUES(status), note = VALUES(note), edited_by = VALUES(edited_by)`,
    [userId, day, ci, t(d.check_out), d.status, d.note ? String(d.note).slice(0, 255) : null, editor]);
}

export async function clearDay(userId: number, day: string) {
  await execute('DELETE FROM attendance WHERE user_id = ? AND day = ?', [userId, day]);
}
