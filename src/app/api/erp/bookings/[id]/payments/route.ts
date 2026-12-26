import { execute } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { parseId, readJson } from '@/lib/server/admin-resource';
import { addBookingNote, getBooking, recalcBooking } from '@/lib/server/bookings';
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
    const bk = await getBooking(id);
    if (!bk) throw new HttpError(404, 'Not found');
    const b = await readJson(req);
    const amount = money(b.amount, 'Amount');
    if (amount <= 0) throw new HttpError(422, 'Amount must be more than zero');
    if (!(PAY_METHODS as readonly string[]).includes(b.method)) throw new HttpError(422, 'Choose a payment method');
    const verify = !!b.verified && can.verifyPayments(user.role);
    const confirmedBy = verify ? (await staffId(b.confirmed_by)) ?? user.id : null;
    const trx = b.trx_id ? cleanText(b.trx_id, 80) : null;
    if (trx) {
      const { queryOne } = await import('@/lib/db');
      const dup = await queryOne<{ invoice_no: string }>("SELECT b.invoice_no FROM booking_payments p JOIN bookings b ON b.id = p.booking_id WHERE p.trx_id = ? AND p.method = ? AND p.status IN ('pending','verified')", [trx, b.method]);
      if (dup && !b.allow_duplicate) throw new HttpError(409, `This transaction ID is already recorded on ${dup.invoice_no}.`);
    }
    const ins = await execute(
      `INSERT INTO booking_payments (booking_id, amount, method, channel, status, trx_id, sender, note, submitted_by, recorded_by, confirmed_by, confirmed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'staff', ?, ?, ${verify ? 'NOW()' : 'NULL'})`,
      [id, amount, b.method, ['eps', 'sslcommerz'].includes(b.method) ? 'online' : 'manual', verify ? 'verified' : 'pending', trx,
        b.sender ? cleanText(b.sender, 60) : null, b.note ? cleanText(b.note, 500) : null, user.id, confirmedBy]);
    // Staff took a payment for a form the guest never paid: it is a real booking now.
    await execute('UPDATE bookings SET awaiting_payment = 0 WHERE id = ?', [id]);
    await recalcBooking(id);
    await addBookingNote(id, user.id, `Payment recorded: ${amount.toFixed(2)} via ${b.method}${trx ? ` (${trx})` : ''} · ${verify ? 'verified' : 'pending verification'}`);
    await logActivity(user.id, 'create', 'payment', String(id), { amount, method: b.method, verified: verify });
    return json({ ok: true, id: ins.insertId }, 201);
  });
}
