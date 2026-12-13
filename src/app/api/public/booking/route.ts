import { bookingSchema, fieldErrors, looksLikeBot } from '@/lib/validation';
import { handle, json } from '@/lib/server/api';
import { publicFormGuard } from '@/lib/server/public-forms';
import { createBooking, resolveBookable } from '@/lib/server/bookings';
import { userAgent } from '@/lib/server/request';
import { lp } from '@/lib/i18n';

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
    const b = await createBooking({
      item, destination: item ? undefined : d.destination, name: d.name, phone: d.phone, email: d.email,
      check_in: d.check_in, check_out: d.check_out, adults: d.adults, children: d.children, rooms: typeof d.rooms === 'number' ? d.rooms : null,
      preferred_payment: d.preferred_payment && /^[a-z]{2,30}$/.test(d.preferred_payment) ? d.preferred_payment : undefined,
      customer_note: d.message, locale: d.locale, ip, user_agent: await userAgent(),
    });
    return json({ ok: true, invoice_no: b.invoice_no, url: lp(d.locale, `/booking/${b.token}?new=1`) });
  });
}
