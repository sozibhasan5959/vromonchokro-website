import type { PopupOffer, PopupPicks } from '@/components/site/OfferPopup';
import { offerHref } from '@/components/site/Offers';
import type { Dict } from '@/lib/dictionary';
import { formatDate, formatMoney, lp, pick, type Locale } from '@/lib/i18n';
import type { Row } from '@/lib/repos/content';

/** Database rows to what the popup shows. Used by the website and by the preview in the ERP. */
export function popupOffer(o: Row, locale: Locale, t: Dict): PopupOffer {
  const until = o.valid_until ? String(o.valid_until instanceof Date ? o.valid_until.toISOString() : o.valid_until).slice(0, 10) : '';
  return {
    key: `${o.id}:${String(o.updated_at instanceof Date ? o.updated_at.getTime() : o.updated_at || '')}`,
    title: pick(o, 'title', locale),
    subtitle: pick(o, 'subtitle', locale) || undefined,
    badge: pick(o, 'badge', locale) || undefined,
    image: o.image || null,
    code: o.promo_code || null,
    href: offerHref(o, locale),
    external: /^https?:/.test(o.link_url || ''),
    until: until ? t.popupUntil.replace('{date}', formatDate(until, locale)) : undefined,
  };
}

export function popupPackages(rows: Row[], locale: Locale, t: Dict): PopupPicks {
  return {
    key: `picks:${rows.map((x) => `${x.kind}${x.id}`).join(',')}`,
    title: t.popupPicksTitle,
    subtitle: t.popupPicksText,
    items: rows.map((x) => ({
      title: pick(x, x.kind === 'property' ? 'name' : 'title', locale), image: x.cover_image || null,
      meta: [pick(x, 'location', locale), pick(x, 'duration', locale)].filter(Boolean).join(' · ') || undefined,
      price: Number(x.price_from) ? formatMoney(x.price_from, x.currency || 'BDT', locale) : undefined, from: t.stayFrom,
      href: lp(locale, x.kind === 'tour' ? `/tours/${x.slug}` : x.kind === 'event' ? `/events/${x.slug}` : `/${x.type === 'houseboat' ? 'houseboats' : 'resorts'}/${x.slug}`),
    })),
    allHref: lp(locale, '/tours'), allLabel: t.popupPicksAll,
  };
}

export const popupLabels = (t: Dict) => ({ cta: t.popupCta, later: t.popupLater, close: t.close, copy: t.copy, copied: t.copied, special: t.popupSpecial });
