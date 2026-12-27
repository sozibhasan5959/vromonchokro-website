import 'server-only';
import { query } from '../db';

/**
 * What each person achieved in a month, from the ERP's own records. Calls are the only number people write themselves
 * (daily sales report). A booking counts for whoever received it, else whoever entered it, else whoever it was given to.
 */
export type Score = { user_id: number; name: string; job_title: string | null; leads: number; brought: number; calls: number; bookings: number; sales: number; closed: number; received: number; tasks: number; late: number; sent_back: number; reports: number };
const OWNER = 'COALESCE(b.received_by, b.created_by, b.assigned_to)';

export async function scores(from: string, to: string, userId?: number): Promise<Score[]> {
  const end = new Date(`${to}T00:00:00Z`); end.setUTCDate(end.getUTCDate() + 1);
  const a = [`${from} 00:00:00`, `${end.toISOString().slice(0, 10)} 00:00:00`];
  const one = userId ? Math.trunc(userId) : 0;
  const only = (col: string) => (one ? ` AND ${col} = ${one}` : ` AND ${col} IS NOT NULL`);
  type R = { u: number } & Record<string, number | string>;
  const leadSql = (t: string) => `SELECT COALESCE(assigned_to, created_by) AS u, (created_by IS NOT NULL AND created_by = COALESCE(assigned_to, created_by)) AS own FROM ${t} WHERE created_at >= ? AND created_at < ?`;
  const [users, leads, calls, books, closed, pays, tasks] = await Promise.all([
    query<{ id: number; name: string; job_title: string | null }>(`SELECT id, name, job_title FROM users WHERE is_active = 1${one ? ` AND id = ${one}` : ''} ORDER BY name`),
    query<R>(`SELECT u, COUNT(*) AS n, SUM(own) AS own FROM (${leadSql('enquiries')} UNION ALL ${leadSql('tour_requests')}) x WHERE 1 = 1${only('u')} GROUP BY u`, [...a, ...a]),
    query<R>(`SELECT user_id AS u, SUM(calls) AS n, COUNT(*) AS days FROM sales_reports WHERE day >= ? AND day <= ?${only('user_id')} GROUP BY user_id`, [from, to]),
    query<R>(`SELECT ${OWNER} AS u, COUNT(*) AS n, COALESCE(SUM(b.total), 0) AS total FROM bookings b WHERE b.awaiting_payment = 0 AND b.status <> 'cancelled' AND b.created_at >= ? AND b.created_at < ?${only(OWNER)} GROUP BY 1`, a),
    query<R>(`SELECT ${OWNER} AS u, COUNT(DISTINCT RIGHT(REGEXP_REPLACE(b.phone, '[^0-9]', ''), 11)) AS n FROM bookings b WHERE b.status IN ('confirmed', 'completed') AND COALESCE(b.confirmed_at, b.created_at) >= ? AND COALESCE(b.confirmed_at, b.created_at) < ?${only(OWNER)} GROUP BY 1`, a),
    query<R>(`SELECT p.received_by AS u, COALESCE(SUM(p.amount), 0) AS n FROM booking_payments p WHERE p.status = 'verified' AND COALESCE(p.confirmed_at, p.created_at) >= ? AND COALESCE(p.confirmed_at, p.created_at) < ?${only('p.received_by')} GROUP BY 1`, a),
    query<R>(`SELECT assigned_to AS u, SUM(status = 'done' AND completed_at >= ? AND completed_at < ?) AS n, SUM(status IN ('todo','in_progress') AND due_date < CURDATE()) AS late, SUM(IF(status = 'done' AND completed_at >= ? AND completed_at < ?, sent_back, 0)) AS back FROM tasks WHERE 1 = 1${only('assigned_to')} GROUP BY 1`, [...a, ...a]),
  ]);
  const of = (rows: R[], id: number, k = 'n') => Number(rows.find((r) => Number(r.u) === id)?.[k] || 0);
  return users.map((u) => ({
    user_id: u.id, name: u.name, job_title: u.job_title, leads: of(leads, u.id), brought: of(leads, u.id, 'own'), calls: of(calls, u.id), reports: of(calls, u.id, 'days'), bookings: of(books, u.id), sales: of(books, u.id, 'total'),
    closed: of(closed, u.id), received: of(pays, u.id), tasks: of(tasks, u.id), late: of(tasks, u.id, 'late'), sent_back: of(tasks, u.id, 'back'),
  }));
}
