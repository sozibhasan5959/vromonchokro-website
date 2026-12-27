import 'server-only';
import { execute, queryOne } from '../db';
import type { Booking } from './bookings';
import { publicMethods } from './payments';

export type BookingPaySettings = { advancePercent: number; beforeConfirm: boolean; atBooking: 'optional' | 'required' | 'off'; foreignPercent: number };
export function paySettings(s: Record<string, any> | undefined): BookingPaySettings {
  const pct = Number(s?.advance_percent);
  const at = s?.payment_at_booking;
  const fp = Number(s?.foreign_min_percent);
  return { foreignPercent: s?.foreign_min_percent !== '' && Number.isFinite(fp) && fp >= 0 && fp <= 100 ? fp : 50, advancePercent: Number.isFinite(pct) && pct > 0 && pct <= 100 ? pct : 30, beforeConfirm: !!s?.online_pay_before_confirm, atBooking: at === 'required' || at === 'off' ? at : 'optional' };
}

const ITEM_TABLE: Record<string, { table: string; category: boolean }> = {
  tour: { table: 'tours', category: true }, event: { table: 'events', category: true }, visa: { table: 'visas', category: false },
  resort: { table: 'properties', category: false }, houseboat: { table: 'properties', category: false },
};

/**
 * Smallest first payment in % of the total. Order: what staff set on the booking, what is set on the package, then the
 * house rules: tickets are paid in full, foreign packages at least half (Settings), everything else any amount.
 */
export async function minPercent(b: Booking, s: BookingPaySettings): Promise<number> {
  if (b.min_pay_percent !== null && b.min_pay_percent !== undefined) return Number(b.min_pay_percent);
  if (b.item_type === 'ticket') return 100;
  const t = ITEM_TABLE[String(b.item_type || '')];
  if (!t || !b.item_id) return 0;
  const row = await queryOne<{ min_pay_percent: number | null; category?: string }>(`SELECT min_pay_percent${t.category ? ', category' : ''} FROM ${t.table} WHERE id = ?`, [b.item_id]);
  if (row && row.min_pay_percent !== null) return Number(row.min_pay_percent);
  return row?.category === 'international' ? s.foreignPercent : 0;
}

/** Money the guest already sent that nobody has checked yet. */
export async function pendingAmount(bookingId: number): Promise<number> {
  return Number((await queryOne<{ n: string }>("SELECT COALESCE(SUM(amount), 0) AS n FROM booking_payments WHERE booking_id = ? AND status = 'pending'", [bookingId]))?.n || 0);
}

export type Payable = { advance: number | null; min: number; minPercent: number; full: number; open?: boolean };
const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * What the customer can still pay, from `min` up to `full`. Payments waiting for a check count as paid, so nobody pays
 * the same money twice. `open` = no price yet, so there is no upper limit. Null when nothing is left to pay.
 */
export async function payable(b: Booking, s: BookingPaySettings): Promise<Payable | null> {
  if (b.status === 'cancelled') return null;
  const total = Number(b.total || 0);
  const pending = await pendingAmount(b.id);
  if (total <= 0) return Number(b.awaiting_payment) === 1 && b.status === 'pending' ? { advance: null, min: 10, minPercent: 0, full: 0, open: true } : null;
  const sent = Number(b.paid_amount || 0) + pending;
  const full = r2(total - sent);
  if (full <= 0) return null;
  const pct = await minPercent(b, s);
  const floor = Math.min(10, full);
  const min = Math.min(full, Math.max(floor, Math.ceil((total * pct) / 100) - sent));
  const target = Math.ceil((total * Math.max(s.advancePercent, pct)) / 100) - sent;
  return { advance: target > 0 && target < full ? r2(target) : null, min: r2(min), minPercent: pct, full };
}

/** Same, but only when the guest may pay by card right now (staff confirm the price of ordinary bookings first). */
export async function payableOnline(b: Booking, s: BookingPaySettings): Promise<Payable | null> {
  const instantRoom = !!b.room_id && b.status === 'pending' && Number(b.price_confirmed);
  // A website booking still waiting for its first payment can always pay: that payment is what sends it to staff.
  const draft = Number(b.awaiting_payment) === 1 && b.status === 'pending';
  if (!['confirmed', 'completed'].includes(b.status) && !instantRoom && !draft && !(s.beforeConfirm && Number(b.price_confirmed))) return null;
  return payable(b, s);
}

/**
 * The guest paid (or staff took the money): the booking leaves the "not paid yet" list and staff hear about it, once.
 * Returns false when it was not a draft.
 */
export async function submitBooking(id: number): Promise<boolean> {
  const r = await execute(
    `UPDATE bookings SET awaiting_payment = 0, submitted_at = NOW(), alerted_at = NULL, telegram_at = NULL, telegram_tries = 0, telegram_try_at = NULL
      WHERE id = ? AND awaiting_payment = 1`, [id]);
  if (!r.affectedRows) return false;
  const { queueBookingAlert } = await import('./booking-alerts');
  queueBookingAlert(id);
  return true;
}

/**
 * Every website booking goes to the payment page first and stays a draft (awaiting_payment = 1) until the guest pays or
 * reports a payment: only then does the guest get the confirmation page. Without a usable payment method, or with
 * "payment at booking" off, it goes straight to staff as pending.
 */
export async function startsAsDraft(s: BookingPaySettings, room = false): Promise<boolean> {
  if (!room && s.atBooking === 'off') return false;
  const methods = await publicMethods('en').catch(() => []);
  return methods.some((m) => m.code !== 'cash');
}
