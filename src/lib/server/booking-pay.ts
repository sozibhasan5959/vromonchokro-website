import 'server-only';
import type { Booking } from './bookings';
import { publicMethods } from './payments';

export type BookingPaySettings = { advancePercent: number; beforeConfirm: boolean; atBooking: 'optional' | 'required' | 'off' };
export function paySettings(s: Record<string, any> | undefined): BookingPaySettings {
  const pct = Number(s?.advance_percent);
  const at = s?.payment_at_booking;
  return { advancePercent: Number.isFinite(pct) && pct > 0 && pct <= 100 ? pct : 30, beforeConfirm: !!s?.online_pay_before_confirm, atBooking: at === 'required' || at === 'off' ? at : 'optional' };
}

/** Amounts the customer may pay online right now. Empty when online payment is not allowed yet. */
export function payableAmounts(b: Booking, s: BookingPaySettings): { advance: number | null; full: number } | null {
  const total = Number(b.total || 0);
  const paid = Number(b.paid_amount || 0);
  const due = Math.round((total - paid) * 100) / 100;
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
 * Website bookings with a price go to the payment page first and stay a draft (awaiting_payment = 1) until the guest
 * pays or reports a payment. Without a price, a usable payment method, or with "payment at booking" off, they go
 * straight to staff as pending, as before.
 */
export async function startsAsDraft(total: number, s: BookingPaySettings, room = false): Promise<boolean> {
  if (!(total > 0) || (!room && s.atBooking === 'off')) return false;
  const methods = await publicMethods('en').catch(() => []);
  return methods.some((m) => m.code !== 'cash');
}
