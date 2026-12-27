import 'server-only';
import { execute, queryOne } from '../db';
import { formatMoney, lp } from '../i18n';
import { siteUrl } from '../seo';
import { HttpError } from './api';
import { seesBooking } from './scope';
import { can, type SessionUser } from './auth';
import { addBookingNote, getBooking, type Booking } from './bookings';

/** Check-in, check-out and the customer's invoice. */

const dueOf = (b: Booking) => Math.round((Number(b.total || 0) - Number(b.paid_amount || 0)) * 100) / 100;
const tk = (n: number) => `৳${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

/** The guest sees the invoice (page, PDF) only when staff released it and the whole amount is in. */
export const invoiceVisible = (b: Booking) => !!b.invoice_released_at && Number(b.total) > 0 && dueOf(b) <= 0 && b.status !== 'cancelled';

/** Reservations and admins, or the person this booking (or its check-out) was given to. */
export const canHandleStay = (u: Pick<SessionUser, 'id' | 'role' | 'sections'>, b: Booking) => (can.editBookings(u) && seesBooking(u, b)) || Number(b.assigned_to) === u.id || Number(b.checkout_staff) === u.id;

/**
 * Shows the invoice on the guest's page. The guest hears about it once at most: one e-mail, and only when the
 * booking has an address and the office mailbox is set up.
 */
export async function releaseInvoice(id: number, userId: number | null): Promise<{ released: boolean; mailed: boolean; mailError?: string }> {
  const b = await getBooking(id);
  if (!b) throw new HttpError(404, 'Not found');
  if (b.status === 'cancelled') throw new HttpError(422, 'This booking is cancelled.');
  if (Number(b.total) <= 0) throw new HttpError(422, 'Set the price first.');
  if (dueOf(b) > 0) throw new HttpError(422, `${tk(dueOf(b))} is still due. The guest gets the invoice once the full amount is paid and verified.`);
  const r = await execute('UPDATE bookings SET invoice_released_at = NOW(), invoice_released_by = ? WHERE id = ? AND invoice_released_at IS NULL', [userId, id]);
  if (r.affectedRows) await addBookingNote(id, userId, 'Invoice shown to the guest on the booking page');
  const { mailConfig, sendMail } = await import('./mailer');
  if (!b.email || !(await mailConfig())) return { released: true, mailed: false };
  // One mail per booking, even if the button is pressed twice.
  const claim = await execute('UPDATE bookings SET invoice_mailed_at = NOW() WHERE id = ? AND invoice_mailed_at IS NULL', [id]);
  if (!claim.affectedRows) return { released: true, mailed: false };
  const en = b.locale === 'en';
  const link = `${siteUrl()}${lp(en ? 'en' : 'bn', `/booking/${b.token}`)}`;
  const total = formatMoney(Number(b.total), b.currency || 'BDT', en ? 'en' : 'bn');
  const lines = en
    ? [`Dear ${b.name},`, `Your payment has been successful. We have received the full amount (${total}) for booking ${b.invoice_no}.`, 'You can see and download your invoice here:']
    : [`প্রিয় ${b.name},`, `আপনার পেমেন্ট সফল হয়েছে। বুকিং ${b.invoice_no} এর পুরো টাকা (${total}) আমরা পেয়েছি।`, 'আপনার ইনভয়েস এখানে দেখতে ও ডাউনলোড করতে পারবেন:'];
  const bye = en ? 'Thank you for travelling with VromonChokro.' : 'ভ্রমণচক্রের সাথে থাকার জন্য ধন্যবাদ।';
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
  try {
    await sendMail(b.email, en ? `Payment successful: invoice ${b.invoice_no}` : `পেমেন্ট সফল হয়েছে: ইনভয়েস ${b.invoice_no}`, [...lines, link, bye].join('\n\n'),
      `<div style="font:16px/1.6 Arial,'Noto Sans Bengali',sans-serif;color:#1d2140;max-width:520px;margin:auto;padding:24px">${lines.map((l) => `<p>${esc(l)}</p>`).join('')}<p style="margin:24px 0"><a href="${link}" style="background:#272c57;color:#fff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:bold">${en ? 'Open my invoice' : 'ইনভয়েস দেখুন'}</a></p><p>${bye}</p></div>`);
    await addBookingNote(id, userId, `Invoice link e-mailed to ${b.email}`);
    return { released: true, mailed: true };
  } catch (e) {
    await execute('UPDATE bookings SET invoice_mailed_at = NULL WHERE id = ?', [id]);
    await addBookingNote(id, userId, `Invoice e-mail to ${b.email} failed: ${(e as Error).message}`);
    return { released: true, mailed: false, mailError: (e as Error).message };
  }
}

export async function hideInvoice(id: number, userId: number) {
  const r = await execute('UPDATE bookings SET invoice_released_at = NULL, invoice_released_by = NULL WHERE id = ? AND invoice_released_at IS NOT NULL', [id]);
  if (r.affectedRows) await addBookingNote(id, userId, 'Invoice hidden from the guest again');
}

export async function checkInGuest(id: number, user: SessionUser) {
  const b = await getBooking(id);
  if (!b) throw new HttpError(404, 'Not found');
  if (!canHandleStay(user, b)) throw new HttpError(403, 'This booking is not assigned to you.');
  if (b.status !== 'confirmed') throw new HttpError(422, b.status === 'pending' ? 'Confirm the booking first, then check the guest in.' : `This booking is ${b.status}.`);
  const r = await execute('UPDATE bookings SET checked_in_at = NOW(), checked_in_by = ? WHERE id = ? AND checked_in_at IS NULL', [user.id, id]);
  if (!r.affectedRows) throw new HttpError(409, 'The guest is already checked in.');
  await addBookingNote(id, user.id, 'Guest checked in');
}

/** Check-out finishes the booking. With nothing due the guest gets the invoice at the same moment. */
export async function checkOutGuest(id: number, user: SessionUser, force: boolean) {
  const b = await getBooking(id);
  if (!b) throw new HttpError(404, 'Not found');
  if (!canHandleStay(user, b)) throw new HttpError(403, 'This booking is not assigned to you.');
  if (b.checked_out_at) throw new HttpError(409, 'The guest is already checked out.');
  if (!b.checked_in_at) throw new HttpError(422, 'Check the guest in first.');
  if (b.status !== 'confirmed') throw new HttpError(422, `This booking is ${b.status}.`);
  const due = dueOf(b);
  const waiting = await queryOne<{ n: number }>("SELECT COUNT(*) AS n FROM booking_payments WHERE booking_id = ? AND status = 'pending'", [id]);
  if (due > 0 && !force) {
    throw new HttpError(409, `${tk(due)} is still due${Number(waiting?.n) ? ' (a payment is waiting to be verified)' : ''}. Check out anyway? The guest gets the invoice only after the rest is paid.`, { confirm: 'force' });
  }
  await execute("UPDATE bookings SET checked_out_at = NOW(), checked_out_by = ?, status = 'completed' WHERE id = ? AND checked_out_at IS NULL", [user.id, id]);
  await addBookingNote(id, user.id, `Guest checked out${due > 0 ? ` with ${tk(due)} due` : ''}`);
  return due > 0 || Number(b.total) <= 0 ? { released: false, mailed: false } : releaseInvoice(id, user.id);
}

/** Pressed by mistake: reservations and admins can take the last step back. */
export async function undoStay(id: number, user: SessionUser) {
  if (!can.editBookings(user)) throw new HttpError(403, 'Only reservations staff and admins can undo this.');
  const b = await getBooking(id);
  if (!b || !seesBooking(user, b)) throw new HttpError(404, 'Not found');
  if (b.checked_out_at) {
    await execute("UPDATE bookings SET checked_out_at = NULL, checked_out_by = NULL, status = 'confirmed' WHERE id = ?", [id]);
    await addBookingNote(id, user.id, 'Check-out undone');
  } else if (b.checked_in_at) {
    await execute('UPDATE bookings SET checked_in_at = NULL, checked_in_by = NULL WHERE id = ?', [id]);
    await addBookingNote(id, user.id, 'Check-in undone');
  }
}
