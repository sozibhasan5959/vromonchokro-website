import { handle, json } from '@/lib/server/api';
import { publicFormGuard } from '@/lib/server/public-forms';
import { resolveBookable } from '@/lib/server/bookings';
import { checkPromo } from '@/lib/server/offers';
import { dhakaToday } from '@/lib/dates';

/** Live promo check for the booking form. The booking API checks the code again before saving. */
export async function POST(req: Request) {
  return handle(async () => {
    await publicFormGuard('promo', 30);
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const code = String(body.code || '').slice(0, 40);
    const locale = body.locale === 'bn' ? 'bn' : 'en';
    const adults = Math.max(1, Math.min(500, Number(body.adults) || 1));
    const item = typeof body.item === 'string' ? await resolveBookable(body.item.slice(0, 200), locale) : null;
    const res = await checkPromo(code, { itemType: item?.type ?? null, amount: item?.price ? item.price * adults : 0, today: dhakaToday() });
    if (!res.ok) return json({ ok: false, error: res.error, min: res.min ?? null });
    return json({ ok: true, code: res.code, discount: res.discount, kind: res.kind, title: locale === 'en' ? res.title_en || res.title_bn : res.title_bn });
  });
}
