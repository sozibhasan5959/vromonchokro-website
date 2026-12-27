import { bookingSchema, fieldErrors, looksLikeBot } from '@/lib/validation';
import { handle, json } from '@/lib/server/api';
import { publicFormGuard } from '@/lib/server/public-forms';
import { createBooking, resolveBookable } from '@/lib/server/bookings';
import { userAgent } from '@/lib/server/request';
import { lp } from '@/lib/i18n';
import { execute } from '@/lib/db';
import { getSettings } from '@/lib/repos/content';
import { paySettings, startsAsDraft } from '@/lib/server/booking-pay';
import { checkPromo } from '@/lib/server/offers';

export async function POST(req: Request) {
  return handle(async () => {
    const ip = await publicFormGuard('booking', 6);
    const body = await req.json().catch(() => ({}));
    const parsed = bookingSchema.safeParse(body);
    if (!parsed.success) return json({ error: 'formError', fields: fieldErrors(parsed.error) }, 422);
    const d = parsed.data;
    if (looksLikeBot(d)) return json({ ok: true, url: lp(d.locale, '/') });
    const item = await resolveBookable(d.item, d.locale);
    if (d.item && !item && !d.destination) return json({ error: 'formError', fields: { item: d.item.includes('#') ? 'tpChanged' : 'required' } }, 422);
    const today = new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);
    if (d.check_in && d.check_in < today) return json({ error: 'formError', fields: { check_in: 'required' } }, 422);
    const ps = paySettings((await getSettings()).booking);
    // The guest pays on the next page. Staff only hear about it once a payment comes in.
    const draft = await startsAsDraft(ps);
    // Promo code: checked again here (never trust the browser), then one use is reserved atomically.
    let promo: { code: string; discount: number } | null = null;
    if (d.promo_code) {
      const qty = Math.max(1, d.adults);
      const res = await checkPromo(d.promo_code, { itemType: item?.type ?? null, amount: item?.price ? item.price * qty : 0, today });
      if (!res.ok) return json({ error: 'promo', fields: { promo_code: res.error } }, 422);
      const used = await execute('UPDATE offers SET used_count = used_count + 1 WHERE id = ? AND (usage_limit IS NULL OR used_count < usage_limit)', [res.offerId]);
      if (!used.affectedRows) return json({ error: 'promo', fields: { promo_code: 'promoUsedUp' } }, 422);
      promo = { code: res.code, discount: res.discount };
    }
    const b = await createBooking({
      item, destination: item ? undefined : d.destination, name: d.name, phone: d.phone, email: d.email,
      check_in: d.check_in, check_out: d.check_out, adults: d.adults, children: d.children, rooms: typeof d.rooms === 'number' ? d.rooms : null,
      preferred_payment: d.preferred_payment && /^[a-z]{2,30}$/.test(d.preferred_payment) ? d.preferred_payment : undefined,
      customer_note: d.message, locale: d.locale, ip, user_agent: await userAgent(),
      discount: promo?.discount || 0, promo_code: promo?.code ?? null, draft,
    }).catch(async (e) => {
      if (promo) await execute('UPDATE offers SET used_count = GREATEST(used_count - 1, 0) WHERE promo_code = ?', [promo.code]).catch(() => {});
      throw e;
    });
    return json({ ok: true, invoice_no: b.invoice_no, url: lp(d.locale, `/booking/${b.token}${draft ? '/pay' : '?new=1'}`) });
  });
}
