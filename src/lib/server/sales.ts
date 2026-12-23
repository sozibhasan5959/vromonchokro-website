import 'server-only';
import { execute, query, queryOne } from '../db';
import { dhakaToday } from '../dates';
import { HttpError } from './api';

/**
 * Daily sales reports from the team. Each member writes one report per day (leads, calls, bookings closed,
 * sales value, cash collected, a note) and can correct it later; the month view adds the days up.
 * Next to what they wrote, the ERP's own numbers: bookings the member took that day.
 */

export type SalesReport = {
  id: number; user_id: number; day: string; leads: number; calls: number; bookings_count: number; sales_amount: string; collected_amount: string;
  note: string | null; updated_at: string;
};
export type Member = { id: number; name: string; job_title: string | null; role: string };

/** How many days back a member may still fill in or change their own report. Admins can change any day. */
export const EDIT_DAYS = 7;
const COLS = "id, user_id, DATE_FORMAT(day, '%Y-%m-%d') AS day, leads, calls, bookings_count, sales_amount, collected_amount, note, updated_at";

const addDays = (day: string, n: number) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const nextMonth = (ym: string) => { const d = new Date(`${ym}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + 1); return d.toISOString().slice(0, 7); };

export function canEditDay(day: string, head: boolean) {
  const today = dhakaToday();
  if (day > today) return false;
  return head || day >= addDays(today, -EDIT_DAYS);
}

export const members = () =>
  query<Member>('SELECT id, name, job_title, role FROM users WHERE is_active = 1 ORDER BY name');

/** ERP bookings each member took between two days (inclusive): count and booked value. */
async function erpNumbers(from: string, to: string, userId?: number) {
  return query<{ user_id: number; d: string; n: number; total: number }>(
    `SELECT COALESCE(b.received_by, b.created_by, b.assigned_to) AS user_id, DATE_FORMAT(b.created_at, '%Y-%m-%d') AS d, COUNT(*) AS n, COALESCE(SUM(b.total), 0) AS total
       FROM bookings b WHERE b.awaiting_payment = 0 AND b.status <> 'cancelled' AND b.created_at >= ? AND b.created_at < ?
        AND COALESCE(b.received_by, b.created_by, b.assigned_to) IS NOT NULL${userId ? ' AND COALESCE(b.received_by, b.created_by, b.assigned_to) = ?' : ''}
      GROUP BY 1, 2`, [`${from} 00:00:00`, `${addDays(to, 1)} 00:00:00`, ...(userId ? [userId] : [])]);
}

export async function dayReport(day: string, userId?: number) {
  const [reports, erp] = await Promise.all([
    query<SalesReport>(`SELECT ${COLS} FROM sales_reports WHERE day = ?${userId ? ' AND user_id = ?' : ''}`, [day, ...(userId ? [userId] : [])]),
    erpNumbers(day, day, userId),
  ]);
  return { reports, erp };
}

export async function monthReport(month: string, userId?: number) {
  const from = `${month}-01`, to = addDays(`${nextMonth(month)}-01`, -1);
  const [reports, erp] = await Promise.all([
    query<SalesReport>(`SELECT ${COLS} FROM sales_reports WHERE day BETWEEN ? AND ?${userId ? ' AND user_id = ?' : ''} ORDER BY day`, [from, to, ...(userId ? [userId] : [])]),
    erpNumbers(from, to, userId),
  ]);
  return { from, to, reports, erp };
}

const count = (v: unknown, label: string) => {
  const n = v === '' || v === undefined || v === null ? 0 : Number(v);
  if (!Number.isInteger(n) || n < 0 || n > 100_000) throw new HttpError(422, `${label} must be a whole number from 0`);
  return n;
};
const money = (v: unknown, label: string) => {
  const n = v === '' || v === undefined || v === null ? 0 : Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 1_000_000_000) throw new HttpError(422, `${label} must be 0 or more`);
  return Math.round(n * 100) / 100;
};

export async function saveReport(userId: number, day: string, b: Record<string, unknown>, by: number) {
  const row = {
    leads: count(b.leads, 'Leads'), calls: count(b.calls, 'Calls and messages'), bookings_count: count(b.bookings_count, 'Bookings'),
    sales_amount: money(b.sales_amount, 'Sales'), collected_amount: money(b.collected_amount, 'Cash collected'),
    note: String(b.note ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B-\u001F]/g, '').trim().slice(0, 2000) || null,
  };
  await execute(
    `INSERT INTO sales_reports (user_id, day, leads, calls, bookings_count, sales_amount, collected_amount, note, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE leads = VALUES(leads), calls = VALUES(calls), bookings_count = VALUES(bookings_count), sales_amount = VALUES(sales_amount),
       collected_amount = VALUES(collected_amount), note = VALUES(note), updated_by = VALUES(updated_by)`,
    [userId, day, row.leads, row.calls, row.bookings_count, row.sales_amount, row.collected_amount, row.note, by]);
  return queryOne<SalesReport>(`SELECT ${COLS} FROM sales_reports WHERE user_id = ? AND day = ?`, [userId, day]);
}

export const deleteReport = (userId: number, day: string) => execute('DELETE FROM sales_reports WHERE user_id = ? AND day = ?', [userId, day]);
