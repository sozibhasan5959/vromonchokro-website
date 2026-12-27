import 'server-only';
import { query } from '../db';

/**
 * The owner's money picture. "Received" is always money that was checked (verified); what guests only reported waits
 * under "to verify". Every payment knows who took it (booking_payments.received_by).
 */
const next = (d: string) => { const x = new Date(`${d}T00:00:00Z`); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10); };
const span = (from: string, to: string) => [`${from} 00:00:00`, `${next(to)} 00:00:00`];
const AT = 'COALESCE(p.confirmed_at, p.created_at)';

export type MoneyNow = { booked: number; bookings: number; paid: number; due: number; received: number; payments: number; refunded: number; spent: number; allDue: number; dueBookings: number; waiting: number; waitingN: number };
export async function moneyIn(from: string, to: string): Promise<MoneyNow> {
  const s = span(from, to);
  const [[b], [p], [e], [d], [w]] = await Promise.all([
    query<Record<string, string>>(`SELECT COUNT(*) AS n, COALESCE(SUM(total), 0) AS total, COALESCE(SUM(LEAST(paid_amount, total)), 0) AS paid, COALESCE(SUM(GREATEST(total - paid_amount, 0)), 0) AS due
      FROM bookings WHERE awaiting_payment = 0 AND status <> 'cancelled' AND created_at >= ? AND created_at < ?`, s),
    query<Record<string, string>>(`SELECT COALESCE(SUM(IF(p.status = 'verified', p.amount, 0)), 0) AS got, SUM(p.status = 'verified') AS n, COALESCE(SUM(IF(p.status = 'refunded', p.amount, 0)), 0) AS back
      FROM booking_payments p WHERE ${AT} >= ? AND ${AT} < ?`, [...s]),
    query<Record<string, string>>('SELECT COALESCE(SUM(amount), 0) AS spent FROM expenses WHERE spent_on >= ? AND spent_on <= ?', [from, to]).catch(() => [{ spent: '0' }]),
    query<Record<string, string>>("SELECT COUNT(*) AS n, COALESCE(SUM(total - paid_amount), 0) AS due FROM bookings WHERE awaiting_payment = 0 AND status <> 'cancelled' AND total > paid_amount"),
    query<Record<string, string>>("SELECT COUNT(*) AS n, COALESCE(SUM(amount), 0) AS sum FROM booking_payments WHERE status = 'pending'"),
  ]);
  return {
    booked: Number(b.total), bookings: Number(b.n), paid: Number(b.paid), due: Number(b.due), received: Number(p.got), payments: Number(p.n || 0), refunded: Number(p.back), spent: Number(e.spent),
    allDue: Number(d.due), dueBookings: Number(d.n), waiting: Number(w.sum), waitingN: Number(w.n),
  };
}

export type Collector = { id: number | null; key: 'staff' | 'online' | 'none'; name: string; cash: number; mobile: number; bank: number; total: number; n: number; waiting: number };
/** Who received how much in these days, split by how it was paid. Money the gateway collected has its own line. */
export async function collectors(from: string, to: string, userId?: number): Promise<Collector[]> {
  const group = `IF(p.submitted_by = 'gateway', -1, COALESCE(p.received_by, 0))`;
  const mine = userId ? ` AND p.received_by = ${Math.trunc(userId)}` : '';
  const rows = await query<Record<string, string | null>>(
    `SELECT ${group} AS who, MAX(u.name) AS name,
            COALESCE(SUM(IF(p.status = 'verified' AND p.method = 'cash', p.amount, 0)), 0) AS cash,
            COALESCE(SUM(IF(p.status = 'verified' AND p.method IN ('bkash','nagad','rocket'), p.amount, 0)), 0) AS mobile,
            COALESCE(SUM(IF(p.status = 'verified', p.amount, 0)), 0) AS total, SUM(p.status = 'verified') AS n,
            COALESCE(SUM(IF(p.status = 'pending', p.amount, 0)), 0) AS waiting
       FROM booking_payments p LEFT JOIN users u ON u.id = p.received_by
      WHERE p.status IN ('verified', 'pending') AND ${AT} >= ? AND ${AT} < ?${mine} GROUP BY who ORDER BY total DESC, waiting DESC`, span(from, to));
  return rows.map((r) => {
    const id = Number(r.who), cash = Number(r.cash), mobile = Number(r.mobile), total = Number(r.total);
    return {
      id: id > 0 ? id : null, key: id > 0 ? 'staff' as const : id < 0 ? 'online' as const : 'none' as const, name: id > 0 ? r.name || `Staff #${id}` : id < 0 ? 'Paid online' : total ? 'Nobody written down' : 'Sent by guests, not checked yet',
      cash, mobile, bank: Math.round((total - cash - mobile) * 100) / 100, total, n: Number(r.n || 0), waiting: Number(r.waiting),
    };
  });
}
