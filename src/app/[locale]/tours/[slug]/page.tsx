import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { JsonLd, breadcrumbLd } from '@/components/site/misc';
import { TourView } from '@/components/site/TourView';
import { getTour, listTours } from '@/lib/repos/content';
import { ctx } from '@/lib/page';
import { isLocale, lp, pick } from '@/lib/i18n';
import { publicMethods } from '@/lib/server/payments';
import { paySettings } from '@/lib/server/booking-pay';
import { parsePackages } from '@/lib/tour-packages';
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
  const related = (await listTours({ category: tour.category, limit: 4 })).filter((r) => r.id !== tour.id).slice(0, 3);
  const crumbs = [{ label: t.breadcrumbHome, href: '/' }, { label: catLabel, href: catHref }, { label: title }];
  const base = siteUrl(settings.seo);
  const content = pick(tour, 'content', locale);

  // Payment is the next page when there is a way to pay online; otherwise the form sends a request.
  const payNext = paySettings(settings.booking).atBooking !== 'off' && (await publicMethods(locale)).some((m) => m.code !== 'cash');
  const prices = parsePackages(tour.packages).map((p) => p.price).filter((x): x is number => !!x);
  const from = prices.length ? Math.min(...prices) : Number(tour.price_from) || 0;

  const ld = (
    <>
      <JsonLd data={breadcrumbLd(base, locale, crumbs)} />
      <JsonLd data={{
        '@context': 'https://schema.org', '@type': 'TouristTrip', name: title,
        description: pick(tour, 'summary', locale) || excerpt(content, 300), image: absUrl(base, tour.cover_image),
        url: `${base}${lp(locale, `/tours/${tour.slug}`)}`, touristType: catLabel,
        provider: { '@type': 'TravelAgency', name: pick(b, 'name', locale), telephone: `+88${b.phone_primary}` },
        ...(from ? { offers: { '@type': 'Offer', price: from, priceCurrency: tour.currency, availability: 'https://schema.org/InStock', url: `${base}${lp(locale, `/tours/${tour.slug}`)}` } } : {}),
      }} />
    </>
  );
  return <TourView tour={tour} locale={locale} t={t} b={b} title={title} crumbs={crumbs} listHref={catHref} catLabel={catLabel} related={related} payNext={payNext} ld={ld} />;
}
