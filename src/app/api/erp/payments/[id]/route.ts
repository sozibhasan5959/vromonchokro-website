import { execute, queryOne } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { parseId, readJson } from '@/lib/server/admin-resource';
import { addBookingNote, recalcBooking } from '@/lib/server/bookings';
import { staffId } from '@/lib/server/booking-admin';
import { settleOnlinePayment } from '@/lib/server/payments';

/** verify | reject | refund | recheck (ask the gateway again). Only accounts and admins. */
export function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await adminGuard(req, can.verifyPayments);
    const id = parseId((await params).id);
    const p = await queryOne<{ booking_id: number; status: string; amount: string; method: string; gateway_ref: string | null }>('SELECT booking_id, status, amount, method, gateway_ref FROM booking_payments WHERE id = ?', [id]);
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
    const status = b.action === 'verify' ? 'verified' : b.action === 'reject' ? 'rejected' : 'refunded';
    await execute(`UPDATE booking_payments SET status = ?, confirmed_by = ?, confirmed_at = NOW(), note = COALESCE(?, note) WHERE id = ?`, [status, by, b.note ? String(b.note).slice(0, 500) : null, id]);
    await recalcBooking(p.booking_id);
    const byName = (await queryOne<{ name: string }>('SELECT name FROM users WHERE id = ?', [by]))?.name;
    await addBookingNote(p.booking_id, user.id, `Payment ${Number(p.amount).toFixed(2)} via ${p.method} ${status} by ${byName}`);
    await logActivity(user.id, b.action, 'payment', String(id));
    return json({ ok: true });
  });
}
