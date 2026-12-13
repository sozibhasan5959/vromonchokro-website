import { bookingSchema, fieldErrors, looksLikeBot } from '@/lib/validation';
import { handle, json } from '@/lib/server/api';
import { publicFormGuard } from '@/lib/server/public-forms';
import { createBooking, resolveBookable } from '@/lib/server/bookings';
import { userAgent } from '@/lib/server/request';
import { lp } from '@/lib/i18n';
import { execute, queryOne } from '@/lib/db';
import { cleanText } from '@/lib/server/sanitize';
import { getSettings } from '@/lib/repos/content';
import { paySettings } from '@/lib/server/booking-pay';

export async function POST(req: Request) {
  return handle(async () => {
    const ip = await publicFormGuard('booking', 6);
    const body = await req.json().catch(() => ({}));
    const parsed = bookingSchema.safeParse(body);
    if (!parsed.success) return json({ error: 'formError', fields: fieldErrors(parsed.error) }, 422);
    const d = parsed.data;
    if (looksLikeBot(d)) return json({ ok: true, url: lp(d.locale, '/') });
    const item = await resolveBookable(d.item, d.locale);
    if (d.item && !item && !d.destination) return json({ error: 'formError', fields: { item: 'required' } }, 422);
    const today = new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);
    if (d.check_in && d.check_in < today) return json({ error: 'formError', fields: { check_in: 'required' } }, 422);
    // Optional (or required) advance payment reported with the booking: stays pending until staff verify it.
    const ps = paySettings((await getSettings()).booking);
    let payMethod: string | null = null;
    if (d.pay_method && ps.atBooking !== 'off') {
      const m = await queryOne<{ code: string }>("SELECT code FROM payment_methods WHERE code = ? AND kind = 'manual' AND is_enabled = 1 AND code <> 'cash'", [d.pay_method]);
      if (!m) return json({ error: 'formError', fields: { pay_method: 'required' } }, 422);
      payMethod = m.code;
      if (d.trx_id) {
        const used = await queryOne<{ n: number }>("SELECT COUNT(*) AS n FROM booking_payments WHERE method = ? AND trx_id = ? AND status IN ('pending','verified')", [m.code, cleanText(d.trx_id, 80)]);
        if (Number(used?.n)) return json({ error: 'trxUsed', fields: { trx_id: 'trxUsed' } }, 409);
      }
    }
    if (ps.atBooking === 'required' && !payMethod) {
      const any = await queryOne<{ n: number }>("SELECT COUNT(*) AS n FROM payment_methods WHERE kind = 'manual' AND is_enabled = 1 AND code <> 'cash'");
      if (Number(any?.n)) return json({ error: 'payRequired', fields: { pay_method: 'required' } }, 422);
    }
    const b = await createBooking({
      item, destination: item ? undefined : d.destination, name: d.name, phone: d.phone, email: d.email,
      check_in: d.check_in, check_out: d.check_out, adults: d.adults, children: d.children, rooms: typeof d.rooms === 'number' ? d.rooms : null,
      preferred_payment: d.preferred_payment && /^[a-z]{2,30}$/.test(d.preferred_payment) ? d.preferred_payment : undefined,
      customer_note: d.message, locale: d.locale, ip, user_agent: await userAgent(),
    });
    if (payMethod && d.pay_amount && d.trx_id) {
      await execute(
        "INSERT INTO booking_payments (booking_id, amount, method, channel, status, trx_id, sender, submitted_by) VALUES (?, ?, ?, 'manual', 'pending', ?, ?, 'customer')",
        [b.id, Math.round(Number(d.pay_amount) * 100) / 100, payMethod, cleanText(d.trx_id, 80), d.sender ? cleanText(d.sender, 60) : null]);
    }
    return json({ ok: true, invoice_no: b.invoice_no, url: lp(d.locale, `/booking/${b.token}?new=1`) });
  });
}
