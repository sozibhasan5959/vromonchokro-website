import { execute, queryOne } from '@/lib/db';
import { submitBooking } from '@/lib/server/booking-pay';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { parseId, readJson } from '@/lib/server/admin-resource';
import { addBookingNote, recalcBooking } from '@/lib/server/bookings';
import { claim, ownBooking } from '@/lib/server/scope';
import { PAY_METHODS, money, staffId } from '@/lib/server/booking-admin';
import { cleanText } from '@/lib/server/sanitize';

/**
 * Staff record a payment. Accounts/admins can record it as verified straight away (choosing who confirmed it);
 * other staff record it as pending for accounts to verify.
 */
export function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await adminGuard(req, can.manageBookings);
    const id = parseId((await params).id);
    const bk = await ownBooking(user, id);
    const b = await readJson(req);
    const amount = money(b.amount, 'Amount');
    if (amount <= 0) throw new HttpError(422, 'Amount must be more than zero');
    if (!(PAY_METHODS as readonly string[]).includes(b.method)) throw new HttpError(422, 'Choose a payment method');
    // The same money must not be counted twice: once from the guest's page and once typed here.
    const waiting = await queryOne<{ n: number; sum: string; trx: string | null }>("SELECT COUNT(*) AS n, COALESCE(SUM(amount), 0) AS sum, MAX(trx_id) AS trx FROM booking_payments WHERE booking_id = ? AND status = 'pending' AND submitted_by = 'customer'", [id]);
    if (Number(waiting?.n) && !b.allow_pending) {
      throw new HttpError(409, `The guest already sent a payment of ৳${Number(waiting!.sum)}${waiting!.trx ? ` (TrxID ${waiting!.trx})` : ''} that is waiting to be verified. If it is the same money, verify that one instead. Record another payment anyway?`, { confirm: 'allow_pending' });
    }
    const due = Math.round((Number(bk.total || 0) - Number(bk.paid_amount || 0)) * 100) / 100;
    if (Number(bk.total) > 0 && amount > due + 0.005 && !b.allow_over) {
      throw new HttpError(409, `${due > 0 ? `Only ৳${due} is due` : 'This booking is already paid in full'}. Record ৳${amount} anyway?`, { confirm: 'allow_over' });
    }
    const verify = !!b.verified && can.verifyPayments(user);
    const confirmedBy = verify ? (await staffId(b.confirmed_by)) ?? user.id : null;
    // Who took the money: shown in the owner's list of who holds how much.
    const receivedBy = (await staffId(b.received_by)) ?? confirmedBy ?? user.id;
    const trx = b.trx_id ? cleanText(b.trx_id, 80) : null;
    if (trx) {
      const dup = await queryOne<{ invoice_no: string }>("SELECT b.invoice_no FROM booking_payments p JOIN bookings b ON b.id = p.booking_id WHERE p.trx_id = ? AND p.method = ? AND p.status IN ('pending','verified')", [trx, b.method]);
      if (dup && !b.allow_duplicate) throw new HttpError(409, `This transaction ID is already recorded on ${dup.invoice_no}.`);
    }
    const ins = await execute(
      `INSERT INTO booking_payments (booking_id, amount, method, channel, status, trx_id, sender, note, submitted_by, recorded_by, received_by, confirmed_by, confirmed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'staff', ?, ?, ?, ${verify ? 'NOW()' : 'NULL'})`,
      [id, amount, b.method, ['eps', 'sslcommerz'].includes(b.method) ? 'online' : 'manual', verify ? 'verified' : 'pending', trx,
        b.sender ? cleanText(b.sender, 60) : null, b.note ? cleanText(b.note, 500) : null, user.id, receivedBy, confirmedBy]);
    // Staff took a payment for a form the guest never paid: it is a real booking now.
    await claim(user, 'booking', bk);
    await submitBooking(id);
    await recalcBooking(id);
    await addBookingNote(id, user.id, `Payment recorded: ${amount.toFixed(2)} via ${b.method}${trx ? ` (${trx})` : ''} · ${verify ? 'verified' : 'pending verification'}`);
    await logActivity(user.id, 'create', 'payment', String(id), { amount, method: b.method, verified: verify });
    return json({ ok: true, id: ins.insertId }, 201);
  });
}
