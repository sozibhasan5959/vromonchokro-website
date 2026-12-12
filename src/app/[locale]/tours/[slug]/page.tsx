import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Clock, MapPin, Tag } from 'lucide-react';
import { PageHero, Html, ListBlock, JsonLd, breadcrumbLd } from '@/components/site/misc';
import { BookingAside } from '@/components/site/BookingAside';
import { Gallery } from '@/components/site/Gallery';
import { TourCard } from '@/components/site/cards';
import { getTour, listTours } from '@/lib/repos/content';
import { ctx } from '@/lib/page';
import { isFallback, isLocale, lines, lp, parseJson, pick } from '@/lib/i18n';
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

  return (
    <>
      <PageHero locale={locale} title={title} image={tour.cover_image} crumbs={crumbs}>
        <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-white/90">
          {pick(tour, 'duration', locale) ? <li className="flex items-center gap-2"><Clock aria-hidden className="size-4" />{pick(tour, 'duration', locale)}</li> : null}
          {pick(tour, 'location', locale) ? <li className="flex items-center gap-2"><MapPin aria-hidden className="size-4" />{pick(tour, 'location', locale)}</li> : null}
          <li className="flex items-center gap-2"><Tag aria-hidden className="size-4" />{catLabel}</li>
        </ul>
      </PageHero>

      <div className="container-x grid gap-12 py-12 pb-28 lg:grid-cols-[1fr_24rem] lg:py-16">
        <div className="min-w-0 space-y-12">
          {pick(tour, 'summary', locale) ? <p className="max-w-3xl text-xl leading-relaxed text-ink-700">{pick(tour, 'summary', locale)}</p> : null}
          {lines(pick(tour, 'highlights', locale)).length ? (
            <div className="rounded-[var(--radius-card)] bg-forest-50 p-6 md:p-8"><ListBlock title={t.highlights} items={lines(pick(tour, 'highlights', locale))} /></div>
          ) : null}
          {content ? (
            <section>
              <h2 className="mb-5 text-2xl font-bold text-forest-950">{t.overview}</h2>
              {isFallback(tour, 'content', locale) ? <p className="mb-4 text-sm text-ink-500">{t.translationNote}</p> : null}
              <Html html={content} />
            </section>
          ) : null}
          {(lines(pick(tour, 'inclusions', locale)).length || lines(pick(tour, 'exclusions', locale)).length) ? (
            <section className="grid gap-8 border-t border-sand-200 pt-10 sm:grid-cols-2">
              <ListBlock title={t.includes} items={lines(pick(tour, 'inclusions', locale))} />
              <ListBlock title={t.excludes} items={lines(pick(tour, 'exclusions', locale))} tone="minus" />
            </section>
          ) : null}
          {itinerary.length ? (
            <section>
              <h2 className="mb-6 text-2xl font-bold text-forest-950">{t.itinerary}</h2>
              <ol className="relative space-y-8 border-l-2 border-forest-100 pl-8">
                {itinerary.map((d, n) => (
                  <li key={n} className="relative">
                    <span aria-hidden className="absolute -left-[2.6rem] top-0.5 grid size-7 place-items-center rounded-full bg-forest-800 text-sm font-bold text-white">{n + 1}</span>
                    <h3 className="font-bold text-forest-950">{t.day} {locale === 'bn' ? (n + 1).toLocaleString('bn-BD') : n + 1}: {pick(d, 'title', locale)}</h3>
                    <p className="mt-1 whitespace-pre-line text-ink-700">{pick(d, 'body', locale)}</p>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
          {gallery.length ? (
            <section>
              <h2 className="mb-5 text-2xl font-bold text-forest-950">{t.gallery}</h2>
              <Gallery images={gallery} alt={title} />
            </section>
          ) : null}
        </div>
        <aside>
          <BookingAside locale={locale} t={t} price={tour.price_from} currency={tour.currency} priceNote={pick(tour, 'price_note', locale)} itemType="tour" itemSlug={tour.slug} itemTitle={title} phone={b.phone_primary} whatsapp={b.whatsapp} />
        </aside>
      </div>

      {related.length ? (
        <section className="bg-sand-100 py-16">
          <div className="container-x">
            <h2 className="mb-8 text-2xl font-bold text-forest-950">{t.related}</h2>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{related.map((r) => <TourCard key={r.id} tour={r} locale={locale} t={t} />)}</div>
          </div>
        </section>
      ) : null}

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
