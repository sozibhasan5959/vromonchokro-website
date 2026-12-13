import 'server-only';
import type { Booking } from './bookings';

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
  if (b.status !== 'confirmed' && !instantRoom && !(s.beforeConfirm && Number(b.price_confirmed))) return null;
  const advanceTarget = Math.ceil((total * s.advancePercent) / 100);
  const advance = paid < advanceTarget && advanceTarget - paid < due ? advanceTarget - paid : null;
  return { advance, full: due };
}
