import { notFound } from 'next/navigation';
import { PageHero, JsonLd, breadcrumbLd } from './misc';
import { PropertyCard } from './cards';
import { getPageSeo, getProperty, listProperties } from '@/lib/repos/content';
import { formatMoney, lines, lp, parseJson, pick, type Locale, pageIntro } from '@/lib/i18n';
import type { Dict } from '@/lib/dictionary';
import { siteUrl, absUrl, excerpt } from '@/lib/seo';
import type { Row } from '@/lib/repos/content';
import { query } from '@/lib/db';
import { lowestPerPerson, pricingOf } from '@/lib/room-pricing';
import { StayView } from './StayView';

type Type = 'resort' | 'houseboat';
const pathOf = (type: Type) => (type === 'houseboat' ? '/houseboats' : '/resorts');

export async function PropertyListing({ type, locale, t }: { type: Type; locale: Locale; t: Dict }) {
  const [items, seo] = await Promise.all([listProperties(type), getPageSeo(type === 'houseboat' ? 'houseboats' : 'resorts')]);
  const title = pick(seo, 'title', locale) || (type === 'houseboat' ? t.houseboats : t.resorts);
  return (
    <>
      <PageHero locale={locale} title={title} intro={pageIntro(seo, locale)} image={seo?.og_image} crumbs={[{ label: t.breadcrumbHome, href: '/' }, { label: title }]} />
      <div className="container-x py-12 md:py-16">
        <div className="grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">{items.map((p) => <PropertyCard key={p.id} p={p} locale={locale} t={t} />)}</div>
      </div>
    </>
  );
}

export async function PropertyDetail({ type, slug, locale, t, settings }: { type: Type; slug: string; locale: Locale; t: Dict; settings: Row }) {
  const p = await getProperty(type, slug);
  if (!p) notFound();
  const b = settings.business || {};
  const name = pick(p, 'name', locale);
  const listLabel = type === 'houseboat' ? t.houseboats : t.resorts;
  const crumbs = [{ label: t.breadcrumbHome, href: '/' }, { label: listLabel, href: pathOf(type) }, { label: name }];
  const facts = parseJson<{ label_bn: string; label_en: string; value: string }[]>(p.facts, []);
  const gallery = parseJson<string[]>(p.gallery, []);
  const others = (await listProperties(type)).filter((o) => o.id !== p.id).slice(0, 3);
  // Rooms set up in ERP > Rooms & photos turn the page into a room-by-room booking page.
  const roomRows = await query<Record<string, string | number | null>>('SELECT * FROM property_rooms WHERE property_id = ? AND is_active = 1', [p.id]).catch(() => []);
  // Lowest price on the page: per-person rooms count with their lowest price per person, the rest per night.
  const prices = roomRows.map((r) => { const pr = pricingOf(r); return pr.mode === 'person' ? lowestPerPerson(pr) : Number(r.price_per_night || p.price_from || 0); }).filter((x) => x > 0);
  const stats = { n: roomRows.length, minp: prices.length ? Math.min(...prices) : null };
  const hasRooms = stats.n > 0;
  const base = siteUrl(settings.seo);
  const content = pick(p, 'content', locale);
  const images = [p.cover_image, ...gallery].filter((x, n, a): x is string => !!x && a.indexOf(x) === n);
  const amenities = lines(pick(p, 'amenities', locale));
  const location = pick(p, 'location', locale);
  const fromPrice = hasRooms && stats?.minp ? formatMoney(Number(stats.minp), p.currency || 'BDT', locale) : formatMoney(p.price_from, p.currency || 'BDT', locale);

  const ld = (
    <>
      <JsonLd data={breadcrumbLd(base, locale, crumbs)} />
      <JsonLd data={{
        '@context': 'https://schema.org', '@type': type === 'houseboat' ? 'LodgingBusiness' : 'Resort', name, image: absUrl(base, p.cover_image),
        description: pick(p, 'summary', locale) || excerpt(content, 300), url: `${base}${lp(locale, `${pathOf(type)}/${p.slug}`)}`,
        address: location, telephone: `+88${b.phone_primary}`,
        ...(amenities.length ? { amenityFeature: amenities.map((a) => ({ '@type': 'LocationFeatureSpecification', name: a, value: true })) } : {}),
        ...(p.check_in ? { checkinTime: p.check_in } : {}), ...(p.check_out ? { checkoutTime: p.check_out } : {}),
        ...(p.price_from ? { priceRange: `${p.currency} ${Number(p.price_from)}+` } : {}),
      }} />
    </>
  );
  const onboard = parseJson<{ title_bn: string; title_en: string; body_bn: string; body_en: string }[]>(p.onboard, []).filter((x) => x && (x.title_bn || x.title_en || x.body_bn || x.body_en));
  const cabinShots = roomRows.flatMap((r) => parseJson<{ type: string; url: string }[]>(r.media_json as string, [])
    .filter((m) => m && m.type === 'image' && m.url).slice(0, 6).map((m) => ({ src: m.url, label: String((locale === 'en' ? r.name_en || r.name_bn : r.name_bn) || '') })));
  const guests = roomRows.reduce((s, r) => s + (Number(r.max_guests) || 0) * (Number(r.units) || 1), 0) || Number(p.max_guests) || 0;
  const cabins = roomRows.reduce((s, r) => s + (Number(r.units) || 1), 0) || Number(p.rooms) || 0;
  const perPersonFrom = roomRows.some((r) => pricingOf(r).mode === 'person');
  return (
    <StayView type={type} p={p} locale={locale} t={t} b={b} name={name} crumbs={crumbs} images={images} cabinShots={cabinShots} content={content}
      amenities={amenities} facts={facts} onboard={onboard} location={location} fromPrice={fromPrice} perPersonFrom={perPersonFrom}
      hasRooms={hasRooms} cabins={cabins} guests={guests} others={others} ld={ld} />
  );
}

export async function propertyMeta(type: Type, slug: string, locale: Locale) {
  const { buildMetadata } = await import('@/lib/seo');
  const p = await getProperty(type, slug);
  if (!p) return {};
  return buildMetadata({
    locale, path: `${pathOf(type)}/${p.slug}`,
    title: pick(p, 'seo_title', locale) || pick(p, 'name', locale),
    description: pick(p, 'seo_description', locale) || pick(p, 'summary', locale) || excerpt(pick(p, 'content', locale)),
    image: p.og_image || p.cover_image,
  });
}
