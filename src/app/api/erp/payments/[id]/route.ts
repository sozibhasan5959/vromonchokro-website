import { execute, queryOne } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, confirmPassword, logActivity } from '@/lib/server/auth';
import { parseId, readJson } from '@/lib/server/admin-resource';
import { removePayments } from '@/lib/server/cleanup';
import { addBookingNote, getBooking, recalcBooking } from '@/lib/server/bookings';
import { money, staffId } from '@/lib/server/booking-admin';
import { settleOnlinePayment } from '@/lib/server/payments';

/** verify | reject | refund | recheck (ask the gateway again). Only accounts and admins. */
export function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await adminGuard(req, can.verifyPayments);
    const id = parseId((await params).id);
    const p = await queryOne<{ booking_id: number; status: string; amount: string; method: string; gateway_ref: string | null; submitted_by: string }>('SELECT booking_id, status, amount, claimed_amount, method, gateway_ref, submitted_by FROM booking_payments WHERE id = ?', [id]);
    if (!p) throw new HttpError(404, 'Not found');
    const b = await readJson(req);
    const by = (await staffId(b.confirmed_by)) ?? user.id;
    const allowed: Record<string, string[]> = { verify: ['pending', 'failed', 'initiated'], reject: ['pending', 'initiated'], refund: ['verified'], recheck: ['initiated', 'failed', 'pending'] };
    if (!allowed[b.action]?.includes(p.status)) throw new HttpError(422, `Cannot ${b.action || 'change'} a ${p.status} payment`);
    if (b.action === 'recheck') {
      if (!p.gateway_ref) throw new HttpError(422, 'Only online payments can be re-checked');
      const r = await settleOnlinePayment(p.gateway_ref);
      await addBookingNote(p.booking_id, user.id, `Gateway re-check: ${r.ok ? 'verified' : 'not paid'}`);
      return json({ ok: true, verified: r.ok });
    }
    if (b.action === 'verify' && p.gateway_ref && !b.force) throw new HttpError(422, 'Online payments are verified by the gateway. Use "Re-check" instead.');
    const claimed = Number(p.amount);
    let amount = claimed;
    if (b.action === 'verify') {
      // The guest typed the amount; staff type what really arrived (statement / screenshot). Only that counts.
      if (b.received !== undefined && b.received !== '') amount = money(b.received, 'Amount received');
      else if (p.submitted_by === 'customer' && !p.gateway_ref) throw new HttpError(422, 'Type the amount you really received.');
      if (amount <= 0) throw new HttpError(422, 'Nothing received? Press Reject instead.');
      const bk = await getBooking(p.booking_id);
      const due = Number(bk?.total || 0) - Number(bk?.paid_amount || 0);
      if (Number(bk?.total) > 0 && amount > due + 0.005 && !b.allow_over) {
        throw new HttpError(409, due <= 0 ? 'This booking is already paid in full. Was this money recorded before? Reject it if it is the same payment. Verify it anyway?' : `Only ৳${due} is due on this booking. Was this money recorded before? Verify ৳${amount} anyway?`, { confirm: 'allow_over' });
      }
    }
    const status = b.action === 'verify' ? 'verified' : b.action === 'reject' ? 'rejected' : 'refunded';
    const took = b.action === 'verify' && !p.gateway_ref; // the guest's own transfer: whoever checks it has the money
    const upd = await execute(`UPDATE booking_payments SET status = ?, received_by = ${took ? 'COALESCE(received_by, ?)' : 'received_by'}, confirmed_by = ?, confirmed_at = NOW(), note = COALESCE(?, note) WHERE id = ? AND status = ?`,
      [status, ...(took ? [by] : []), by, b.note ? String(b.note).slice(0, 500) : null, id, p.status]);
    if (!upd.affectedRows) throw new HttpError(409, 'Someone else just changed this payment. Reload the page.');
    if (amount !== claimed) await execute('UPDATE booking_payments SET amount = ?, claimed_amount = ? WHERE id = ?', [amount, claimed, id]);
    await recalcBooking(p.booking_id);
    const byName = (await queryOne<{ name: string }>('SELECT name FROM users WHERE id = ?', [by]))?.name;
    await addBookingNote(p.booking_id, user.id, `Payment ${amount.toFixed(2)} via ${p.method} ${status} by ${byName}${amount !== claimed ? ` (the guest had typed ${claimed.toFixed(2)})` : ''}`);
    await logActivity(user.id, b.action, 'payment', String(id));
    return json({ ok: true });
  });
}

/** Remove a wrong or test payment for good; the booking's paid and due amounts are counted again. Super admin + password. */
export function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await adminGuard(req, can.deleteBookings);
    const id = parseId((await params).id);
    const b = await readJson(req).catch(() => ({} as Record<string, unknown>));
    const check = await confirmPassword(user.id, String(b.password || ''));
    if (check === 'blocked') throw new HttpError(429, 'Too many wrong passwords. Try again in 15 minutes.');
    if (check === 'wrong') throw new HttpError(403, 'Wrong password. The payment was not deleted.');
    if (!(await removePayments([id], user.id))) throw new HttpError(404, 'Not found');
    return json({ ok: true });
  });
}
