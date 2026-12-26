import 'server-only';
import type { Booking } from './bookings';
import { publicMethods } from './payments';

export type BookingPaySettings = { advancePercent: number; beforeConfirm: boolean; atBooking: 'optional' | 'required' | 'off' };
export function paySettings(s: Record<string, any> | undefined): BookingPaySettings {
  const pct = Number(s?.advance_percent);
  const at = s?.payment_at_booking;
  return { advancePercent: Number.isFinite(pct) && pct > 0 && pct <= 100 ? pct : 30, beforeConfirm: !!s?.online_pay_before_confirm, atBooking: at === 'required' || at === 'off' ? at : 'optional' };
}

/**
 * What the customer may pay right now: any amount up to `full`; `advance` is only a suggestion. `open` = no price yet,
 * so there is no upper limit. Null when payment is not allowed yet.
 */
export function payableAmounts(b: Booking, s: BookingPaySettings): { advance: number | null; full: number; open?: boolean } | null {
  const total = Number(b.total || 0);
  const paid = Number(b.paid_amount || 0);
  const due = Math.round((total - paid) * 100) / 100;
  if (total <= 0 && Number(b.awaiting_payment) === 1 && b.status === 'pending') return { advance: null, full: 0, open: true };
  if (b.status === 'cancelled' || b.status === 'completed' || total <= 0 || due <= 0) return null;
  // Instant room bookings (price fixed from the room rate) can always be paid online: payment confirms them.
  const instantRoom = !!b.room_id && b.status === 'pending' && Number(b.price_confirmed);
  // A website booking still waiting for its first payment can always pay: that payment is what sends it to staff.
  const draft = Number(b.awaiting_payment) === 1 && b.status === 'pending';
  if (b.status !== 'confirmed' && !instantRoom && !draft && !(s.beforeConfirm && Number(b.price_confirmed))) return null;
  const advanceTarget = Math.ceil((total * s.advancePercent) / 100);
  const advance = paid < advanceTarget && advanceTarget - paid < due ? advanceTarget - paid : null;
  return { advance, full: due };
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
