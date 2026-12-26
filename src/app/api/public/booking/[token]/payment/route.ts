import { customerPaymentSchema, fieldErrors, looksLikeBot } from '@/lib/validation';
import { handle, HttpError, json } from '@/lib/server/api';
import { publicFormGuard } from '@/lib/server/public-forms';
import { getBookingByToken } from '@/lib/server/bookings';
import { execute, queryOne } from '@/lib/db';
import { cleanText } from '@/lib/server/sanitize';
import { DocError, PROOF_KEY, saveDoc } from '@/lib/server/documents';
import { lp } from '@/lib/i18n';
import { recheckStay } from '@/lib/server/availability';
import { queuePaymentAlert } from '@/lib/server/booking-alerts';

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
    const trx = d.trx_id ? cleanText(d.trx_id, 80) : '';
    if (!trx && !proof) return json({ error: 'formError', fields: { proof: 'payProofErr' } }, 422);
    const used = trx ? await queryOne<{ n: number }>("SELECT COUNT(*) AS n FROM booking_payments WHERE method = ? AND trx_id = ? AND status IN ('pending','verified')", [m.code, trx]) : null;
    if (Number(used?.n)) return json({ error: 'trxUsed', fields: { trx_id: 'trxUsed' } }, 409);
    // A held room that was not paid in time: make sure nobody else took it before accepting the payment.
    if (b.room_id && Number(b.awaiting_payment) === 1) await recheckStay(b);
    const pending = await queryOne<{ n: number }>("SELECT COUNT(*) AS n FROM booking_payments WHERE booking_id = ? AND status = 'pending'", [b.id]);
    if (Number(pending?.n) >= 5) throw new HttpError(429, 'tooMany');
    let proofId: number | null = null;
    if (proof) {
      try { proofId = await saveDoc(b, proof, PROOF_KEY); } catch (e) {
        if (e instanceof DocError) return json({ error: 'formError', fields: { proof: e.code } }, e.status);
        throw e;
      }
    }
    const ins = await execute(
      "INSERT INTO booking_payments (booking_id, amount, method, channel, status, trx_id, sender, submitted_by, proof_doc_id) VALUES (?, ?, ?, 'manual', 'pending', ?, ?, 'customer', ?)",
      [b.id, Math.round(d.amount * 100) / 100, m.code, trx || null, d.sender ? cleanText(d.sender, 60) : null, proofId],
    );
    const wasDraft = Number(b.awaiting_payment) === 1;
    if (wasDraft) await execute('UPDATE bookings SET awaiting_payment = 0 WHERE id = ?', [b.id]);
    queuePaymentAlert(b.id, ins.insertId);
    return json({ ok: true, url: lp(b.locale === 'en' ? 'en' : 'bn', `/booking/${b.token}${wasDraft ? '?new=1' : ''}`) });
  });
}
