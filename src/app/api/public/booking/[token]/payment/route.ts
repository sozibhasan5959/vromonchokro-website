import { customerPaymentSchema, fieldErrors, looksLikeBot } from '@/lib/validation';
import { handle, HttpError, json } from '@/lib/server/api';
import { publicFormGuard } from '@/lib/server/public-forms';
import { getBookingByToken } from '@/lib/server/bookings';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { queryOne, transaction } from '@/lib/db';
import { cleanText } from '@/lib/server/sanitize';
import { DocError, PROOF_KEY, saveDoc } from '@/lib/server/documents';
import { lp } from '@/lib/i18n';
import { recheckStay } from '@/lib/server/availability';
import { queuePaymentAlert } from '@/lib/server/booking-alerts';
import { payable, paySettings, submitBooking } from '@/lib/server/booking-pay';
import { getSettings } from '@/lib/repos/content';

/** Customer reports a manual payment (bKash, Nagad, bank...). It stays "pending" until staff verify it. */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  return handle(async () => {
    await publicFormGuard('booking-pay', 12);
    const b = await getBookingByToken((await params).token);
    if (!b) throw new HttpError(404, 'Not found');
    if (b.status === 'cancelled') throw new HttpError(409, 'This booking is cancelled');
    // Multipart when a screenshot is attached, JSON otherwise.
    const form = /multipart\/form-data/.test(req.headers.get('content-type') || '') ? await req.formData().catch(() => null) : null;
    const shot = form?.get('proof');
    const proof = shot instanceof File && shot.size ? shot : null;
    const raw = form ? Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === 'string')) : await req.json().catch(() => ({}));
    const parsed = customerPaymentSchema.safeParse(raw);
    if (!parsed.success) return json({ error: 'formError', fields: fieldErrors(parsed.error) }, 422);
    const d = parsed.data;
    if (looksLikeBot(d)) return json({ ok: true });
    const m = await queryOne<{ code: string }>("SELECT code FROM payment_methods WHERE code = ? AND kind = 'manual' AND is_enabled = 1 AND code <> 'cash'", [d.method]);
    if (!m) return json({ error: 'formError', fields: { method: 'required' } }, 422);
    if (!proof) return json({ error: 'formError', fields: { proof: 'payProofErr' } }, 422);
    const trx = d.trx_id;
    const used = await queryOne<{ n: number }>("SELECT COUNT(*) AS n FROM booking_payments WHERE trx_id = ? AND status IN ('pending','verified','refunded')", [trx]);
    if (Number(used?.n)) return json({ error: 'trxUsed', fields: { trx_id: 'trxUsed' } }, 409);
    // The amount: not under the smallest first payment, not over what is still open (money waiting for a check counts).
    const can = await payable(b, paySettings((await getSettings()).booking));
    if (!can) throw new HttpError(409, 'nothingDue');
    const amount = Math.round(d.amount * 100) / 100;
    if (amount < can.min) return json({ error: 'formError', fields: { amount: can.minPercent ? 'payAmountMin' : 'payAmountErr' }, min: can.min }, 422);
    if (!can.open && amount > can.full) return json({ error: 'formError', fields: { amount: 'payOverDue' } }, 422);
    // A held room that was not paid in time: make sure nobody else took it before accepting the payment.
    if (b.room_id && Number(b.awaiting_payment) === 1) await recheckStay(b);
    const pending = await queryOne<{ n: number }>("SELECT COUNT(*) AS n FROM booking_payments WHERE booking_id = ? AND status = 'pending'", [b.id]);
    if (Number(pending?.n) >= 5) throw new HttpError(429, 'tooMany');
    let proofId: number;
    try { proofId = await saveDoc(b, proof, PROOF_KEY); } catch (e) {
      if (e instanceof DocError) return json({ error: 'formError', fields: { proof: e.code } }, e.status);
      throw e;
    }
    // Booking row locked: a double tap or two open tabs never record the same money twice.
    const payId = await transaction(async (conn) => {
      await conn.query('SELECT id FROM bookings WHERE id = ? FOR UPDATE', [b.id]);
      const [[x]] = await conn.query<RowDataPacket[]>(
        `SELECT (SELECT COUNT(*) FROM booking_payments WHERE trx_id = ? AND status IN ('pending','verified','refunded')) AS used,
                (SELECT COALESCE(SUM(amount), 0) FROM booking_payments WHERE booking_id = ? AND status = 'pending') AS waiting, paid_amount, total FROM bookings WHERE id = ?`, [trx, b.id, b.id]);
      if (Number(x.used)) throw new HttpError(409, 'trxUsed');
      if (Number(x.total) > 0 && amount > Number(x.total) - Number(x.paid_amount) - Number(x.waiting) + 0.005) throw new HttpError(409, 'nothingDue');
      const [r] = await conn.query<ResultSetHeader>(
        "INSERT INTO booking_payments (booking_id, amount, method, channel, status, trx_id, sender, submitted_by, proof_doc_id) VALUES (?, ?, ?, 'manual', 'pending', ?, ?, 'customer', ?)",
        [b.id, amount, m.code, trx, cleanText(d.sender, 60), proofId]);
      return r.insertId;
    });
    // First payment: the booking reaches staff now (one message with the payment in it). Later ones get their own message.
    if (!(await submitBooking(b.id))) queuePaymentAlert(b.id, payId);
    return json({ ok: true, url: lp(b.locale === 'en' ? 'en' : 'bn', `/booking/${b.token}?new=1`) });
  });
}
