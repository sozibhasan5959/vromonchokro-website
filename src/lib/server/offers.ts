import 'server-only';
import { queryOne, PUBLISHED } from '../db';

export type PromoResult =
  | { ok: true; code: string; offerId: number; title_bn: string; title_en: string | null; discount: number; kind: string }
  | { ok: false; error: 'promoInvalid' | 'promoExpired' | 'promoNotForItem' | 'promoMinAmount' | 'promoUsedUp'; min?: number };

const ITEM_GROUP: Record<string, string> = { tour: 'tour', event: 'event', resort: 'property', houseboat: 'property', visa: 'visa' };

/**
 * Checks a promo code against today's date, the item type, the estimate and its usage limit,
 * and works out the discount. The website price is an estimate, so staff can still change it.
 */
export async function checkPromo(rawCode: string, opts: { itemType?: string | null; amount?: number | null; today: string }): Promise<PromoResult> {
  const code = String(rawCode || '').toUpperCase().replace(/\s+/g, '');
  if (!/^[A-Z0-9-]{3,40}$/.test(code)) return { ok: false, error: 'promoInvalid' };
  const o = await queryOne<Record<string, any>>(`SELECT * FROM offers WHERE promo_code = ? AND ${PUBLISHED}`, [code]).catch(() => null);
  if (!o) return { ok: false, error: 'promoInvalid' };
  const from = o.valid_from ? String(o.valid_from instanceof Date ? o.valid_from.toISOString() : o.valid_from).slice(0, 10) : null;
  const until = o.valid_until ? String(o.valid_until instanceof Date ? o.valid_until.toISOString() : o.valid_until).slice(0, 10) : null;
  if ((from && opts.today < from) || (until && opts.today > until)) return { ok: false, error: 'promoExpired' };
  if (o.usage_limit && Number(o.used_count) >= Number(o.usage_limit)) return { ok: false, error: 'promoUsedUp' };
  if (o.applies_to !== 'all' && opts.itemType && ITEM_GROUP[opts.itemType] !== o.applies_to) return { ok: false, error: 'promoNotForItem' };
  if (o.applies_to !== 'all' && !opts.itemType) return { ok: false, error: 'promoNotForItem' };
  const amount = Number(opts.amount || 0);
  if (o.min_amount && amount && amount < Number(o.min_amount)) return { ok: false, error: 'promoMinAmount', min: Number(o.min_amount) };
  let discount = 0;
  if (amount > 0 && o.discount_type === 'percent') discount = (amount * Number(o.discount_value)) / 100;
  if (amount > 0 && o.discount_type === 'fixed') discount = Number(o.discount_value);
  if (o.max_discount) discount = Math.min(discount, Number(o.max_discount));
  discount = Math.max(0, Math.min(Math.round(discount), amount));
  return { ok: true, code, offerId: o.id, title_bn: o.title_bn, title_en: o.title_en, discount, kind: o.discount_type };
}
