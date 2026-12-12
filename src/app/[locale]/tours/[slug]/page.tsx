import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Clock, MapPin, Tag, Wallet } from 'lucide-react';
import { Html, ListBlock, JsonLd, breadcrumbLd } from '@/components/site/misc';
import { PackageView, PvSection, notInHtml } from '@/components/site/PackageView';
import { BookingAside } from '@/components/site/BookingAside';
import { TourCard } from '@/components/site/cards';
import { getTour, listTours } from '@/lib/repos/content';
import { ctx } from '@/lib/page';
import { formatMoney, isFallback, isLocale, lines, lp, parseJson, pick } from '@/lib/i18n';
import { buildMetadata, excerpt, siteUrl, absUrl } from '@/lib/seo';

type Props = { params: Promise<{ locale: string; slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const tour = await getTour(decodeURIComponent(slug));
  if (!tour) return {};
  return buildMetadata({
    locale, path: `/tours/${tour.slug}`,
    title: pick(tour, 'seo_title', locale) || pick(tour, 'title', locale),
    description: pick(tour, 'seo_description', locale) || pick(tour, 'summary', locale) || excerpt(pick(tour, 'content', locale)),
    image: tour.og_image || tour.cover_image,
  });
}

export default async function TourPage({ params }: Props) {
  const { locale, t, settings } = await ctx(params);
  const { slug } = await params;
  const tour = await getTour(decodeURIComponent(slug));
  if (!tour) notFound();
  const b = settings.business || {};
  const title = pick(tour, 'title', locale);
  const catLabel = tour.category === 'international' ? t.international : tour.category === 'offbeat' ? t.offbeat : t.domestic;
  const catHref = `/${tour.category === 'offbeat' ? 'offbeat' : tour.category}-tours`;
  const itinerary = parseJson<{ title_bn?: string; title_en?: string; body_bn?: string; body_en?: string }[]>(tour.itinerary, []);
  const gallery = parseJson<string[]>(tour.gallery, []);
  const related = (await listTours({ category: tour.category, limit: 4 })).filter((r) => r.id !== tour.id).slice(0, 3);
  const crumbs = [{ label: t.breadcrumbHome, href: '/' }, { label: catLabel, href: catHref }, { label: title }];
  const base = siteUrl(settings.seo);
  const content = pick(tour, 'content', locale);

  const highlights = lines(pick(tour, 'highlights', locale));
  const inclusions = notInHtml(lines(pick(tour, 'inclusions', locale)), content);
  const exclusions = notInHtml(lines(pick(tour, 'exclusions', locale)), content);
  const images = [tour.cover_image, ...gallery].filter((x, n, a): x is string => !!x && a.indexOf(x) === n);
  const money = formatMoney(tour.price_from as number, tour.currency, locale);

  return (
    <>
      <PackageView
        locale={locale} crumbs={crumbs} eyebrow={catLabel} title={title} summary={pick(tour, 'summary', locale)}
        images={images} viewAllLabel={t.viewPhotos}
        facts={[
          { icon: <Clock />, label: t.duration, value: pick(tour, 'duration', locale) },
          { icon: <MapPin />, label: t.location, value: pick(tour, 'location', locale) },
          { icon: <Tag />, label: t.category, value: catLabel },
          ...(money ? [{ icon: <Wallet />, label: t.startsFrom, value: money }] : []),
        ].filter((f) => f.value)}
        aside={<BookingAside locale={locale} t={t} price={tour.price_from} currency={tour.currency} priceNote={pick(tour, 'price_note', locale)} itemType="tour" itemSlug={tour.slug} itemTitle={title} phone={b.phone_primary} whatsapp={b.whatsapp} />}
        relatedTitle={t.related}
        related={related.length ? <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{related.map((r) => <TourCard key={r.id} tour={r} locale={locale} t={t} />)}</div> : null}
      >
        {highlights.length ? <PvSection><ListBlock title={t.highlights} items={highlights} /></PvSection> : null}
        {content ? (
          <PvSection title={t.overview}>
            {isFallback(tour, 'content', locale) ? <p className="mb-4 text-sm text-ink-500">{t.translationNote}</p> : null}
            <Html html={content} />
          </PvSection>
        ) : null}
        {inclusions.length || exclusions.length ? (
          <PvSection>
            <div className="grid gap-8 sm:grid-cols-2">
              <ListBlock title={t.includes} items={inclusions} />
              <ListBlock title={t.excludes} items={exclusions} tone="minus" />
            </div>
          </PvSection>
        ) : null}
        {itinerary.length ? (
          <PvSection title={t.itinerary}>
            <ol className="relative space-y-8 border-l border-sand-300 pl-8">
              {itinerary.map((d, n) => (
                <li key={n} className="relative">
                  <span aria-hidden className="absolute -left-[2.45rem] top-0.5 grid size-6 place-items-center rounded-full border border-forest-700 bg-paper text-xs font-bold text-forest-800">{n + 1}</span>
                  <h3 className="font-bold text-forest-950">{t.day} {locale === 'bn' ? (n + 1).toLocaleString('bn-BD') : n + 1}: {pick(d, 'title', locale)}</h3>
                  <p className="mt-1 whitespace-pre-line text-ink-700">{pick(d, 'body', locale)}</p>
                </li>
              ))}
            </ol>
          </PvSection>
        ) : null}
      </PackageView>

      <JsonLd data={breadcrumbLd(base, locale, crumbs)} />
      <JsonLd data={{
        '@context': 'https://schema.org', '@type': 'TouristTrip', name: title,
        description: pick(tour, 'summary', locale) || excerpt(content, 300), image: absUrl(base, tour.cover_image),
        url: `${base}${lp(locale, `/tours/${tour.slug}`)}`, touristType: catLabel,
        provider: { '@type': 'TravelAgency', name: pick(b, 'name', locale), telephone: `+88${b.phone_primary}` },
        ...(tour.price_from ? { offers: { '@type': 'Offer', price: Number(tour.price_from), priceCurrency: tour.currency, availability: 'https://schema.org/InStock', url: `${base}${lp(locale, `/tours/${tour.slug}`)}` } } : {}),
      }} />
    </>
  );
}
