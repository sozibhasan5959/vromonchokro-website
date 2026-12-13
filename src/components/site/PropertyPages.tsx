import { notFound } from 'next/navigation';
import { BedDouble, Clock, MapPin, Users } from 'lucide-react';
import { PageHero, Html, ListBlock, JsonLd, breadcrumbLd } from './misc';
import { PackageView, PvSection, type Fact } from './PackageView';
import { PropertyCard } from './cards';
import { BookingAside } from './BookingAside';
import { getPageSeo, getProperty, listProperties } from '@/lib/repos/content';
import { digits, isFallback, lines, lp, parseJson, pick, type Locale } from '@/lib/i18n';
import type { Dict } from '@/lib/dictionary';
import { siteUrl, absUrl, excerpt } from '@/lib/seo';
import type { Row } from '@/lib/repos/content';
import { queryOne } from '@/lib/db';
import { StayBooker } from './StayBooker';

type Type = 'resort' | 'houseboat';
const pathOf = (type: Type) => (type === 'houseboat' ? '/houseboats' : '/resorts');

export async function PropertyListing({ type, locale, t }: { type: Type; locale: Locale; t: Dict }) {
  const [items, seo] = await Promise.all([listProperties(type), getPageSeo(type === 'houseboat' ? 'houseboats' : 'resorts')]);
  const title = pick(seo, 'title', locale) || (type === 'houseboat' ? t.houseboats : t.resorts);
  return (
    <>
      <PageHero locale={locale} title={title} intro={pick(seo, 'description', locale)} crumbs={[{ label: t.breadcrumbHome, href: '/' }, { label: title }]} />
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
  // Room calendar + instant booking, when the property has rooms set up in ERP > Room availability.
  const hasRooms = Number((await queryOne<{ n: number }>('SELECT COUNT(*) AS n FROM property_rooms WHERE property_id = ? AND is_active = 1', [p.id]).catch(() => null))?.n || 0) > 0;
  const base = siteUrl(settings.seo);
  const content = pick(p, 'content', locale);
  const images = [p.cover_image, ...gallery].filter((x, n, a): x is string => !!x && a.indexOf(x) === n);
  const amenities = lines(pick(p, 'amenities', locale));
  const quick = [
    pick(p, 'location', locale) ? { icon: <MapPin />, label: t.location, value: pick(p, 'location', locale) } : null,
    p.check_in ? { icon: <Clock />, label: t.checkIn, value: p.check_in } : null,
    p.check_out ? { icon: <Clock />, label: t.checkOut, value: p.check_out } : null,
    p.rooms ? { icon: <BedDouble />, label: t.rooms, value: digits(p.rooms, locale) } : null,
    p.max_guests ? { icon: <Users />, label: t.maxGuests, value: digits(p.max_guests, locale) } : null,
  ].filter(Boolean) as Fact[];

  return (
    <>
      <PackageView
        locale={locale} crumbs={crumbs} eyebrow={listLabel} title={name} summary={pick(p, 'summary', locale)}
        images={images} viewAllLabel={t.viewPhotos} facts={quick}
        aside={<BookingAside locale={locale} t={t} price={p.price_from} currency={p.currency} priceNote={pick(p, 'price_note', locale)} itemType={type} itemSlug={p.slug} itemTitle={name} phone={b.phone_primary} whatsapp={b.whatsapp} kind="property" />}
        relatedTitle={t.related}
        related={others.length ? <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">{others.map((o) => <PropertyCard key={o.id} p={o} locale={locale} t={t} />)}</div> : null}
      >
        {hasRooms ? <StayBooker slug={p.slug} locale={locale} t={t} holdMinutes={30} /> : null}
        {content ? (
          <PvSection title={t.overview}>
            {isFallback(p, 'content', locale) ? <p className="mb-4 text-sm text-ink-500">{t.translationNote}</p> : null}
            <Html html={content} />
          </PvSection>
        ) : null}
        {amenities.length || facts.length ? (
          <PvSection>
            <div className="grid gap-8 sm:grid-cols-2">
              <ListBlock title={t.amenities} items={amenities} />
              {facts.length ? (
                <div>
                  <h3 className="text-lg font-bold text-forest-950">{t.facts}</h3>
                  <dl className="mt-3 divide-y divide-sand-200">
                    {facts.map((f, n) => (
                      <div key={n} className="flex justify-between gap-4 py-2"><dt className="text-ink-500">{pick(f as Row, 'label', locale)}</dt><dd className="text-right font-medium text-ink-900">{f.value}</dd></div>
                    ))}
                  </dl>
                </div>
              ) : null}
            </div>
          </PvSection>
        ) : null}
      </PackageView>
      <JsonLd data={breadcrumbLd(base, locale, crumbs)} />
      <JsonLd data={{
        '@context': 'https://schema.org', '@type': type === 'houseboat' ? 'LodgingBusiness' : 'Resort', name, image: absUrl(base, p.cover_image),
        description: pick(p, 'summary', locale) || excerpt(content, 300), url: `${base}${lp(locale, `${pathOf(type)}/${p.slug}`)}`,
        address: pick(p, 'location', locale), telephone: `+88${b.phone_primary}`,
        ...(p.check_in ? { checkinTime: p.check_in } : {}), ...(p.check_out ? { checkoutTime: p.check_out } : {}),
        ...(p.price_from ? { priceRange: `${p.currency} ${Number(p.price_from)}+` } : {}),
      }} />
    </>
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
