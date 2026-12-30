import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Img } from './Img';
import { PageHero } from './misc';
import { SortSelect } from './ListingBar';
import { TourCard } from './cards';
import { listDestinations, listEvents, listTours, type Row } from '@/lib/repos/content';
import { digits, lp, pick, type Locale } from '@/lib/i18n';
import type { Dict } from '@/lib/dictionary';
import { cn } from '@/lib/cn';

type Cat = 'domestic' | 'international' | 'offbeat' | undefined;

/** Shared listing for /tours and the three category pages: dated group trips and packages together. */
export async function ToursListing({ locale, t, category, sort, title, intro, image, basePath }: { locale: Locale; t: Dict; category: Cat; sort?: string; title: string; intro?: string | null; image?: string | null; basePath: string }) {
  // Group trips with a fixed date are tours too: they come first, and leave the list by themselves after the trip.
  const region = category === 'international' ? 'international' : category === 'domestic' ? 'domestic' : undefined;
  const [saved, events, places] = await Promise.all([
    listTours({ category, sort }), category === 'offbeat' ? [] : listEvents({ when: 'upcoming', category }), listDestinations({ region }),
  ]);
  const price = (r: Row) => (r.price_from === null || r.price_from === undefined ? null : Number(r.price_from));
  const tours: Row[] = [...events, ...saved];
  if (sort === 'price_asc' || sort === 'price_desc') tours.sort((a, b) => {
    const x = price(a), y = price(b);
    return x === null ? (y === null ? 0 : 1) : y === null ? -1 : sort === 'price_asc' ? x - y : y - x;
  });
  const tabs: { label: string; href: string; active: boolean }[] = [
    { label: t.allTours, href: '/tours', active: !category },
    { label: t.domestic, href: '/domestic-tours', active: category === 'domestic' },
    { label: t.international, href: '/international-tours', active: category === 'international' },
    { label: t.offbeat, href: '/offbeat-tours', active: category === 'offbeat' },
  ];
  const sorts = [
    { v: '', label: t.sortFeatured },
    { v: 'price_asc', label: t.sortPriceLow },
    { v: 'price_desc', label: t.sortPriceHigh },
  ];
  return (
    <>
      <PageHero locale={locale} title={title} intro={intro} image={image} crumbs={[{ label: t.breadcrumbHome, href: '/' }, { label: title }]} />
      <div className="container-x py-10 md:py-14">
        <div className="flex flex-col gap-4 border-b border-sand-200 pb-5 md:flex-row md:items-center md:justify-between">
          <nav aria-label={t.tours} className="scroll-rail -mx-1 auto-cols-max gap-2 px-1">
            {tabs.map((tab) => (
              <Link key={tab.href} href={lp(locale, tab.href)} aria-current={tab.active ? 'page' : undefined}
                className={cn('rounded-full border px-4 py-2 text-sm font-semibold transition-colors', tab.active ? 'border-forest-800 bg-forest-800 text-white' : 'border-sand-300 text-ink-700 hover:border-forest-700')}>
                {tab.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center justify-between gap-4 text-sm">
            <span className="text-ink-500" data-testid="tour-count">{digits(tours.length, locale)} {t.results}</span>
            <SortSelect label={t.sortBy} value={sorts.some((x) => x.v === sort) ? sort! : ''} options={sorts} basePath={lp(locale, basePath)} />
          </div>
        </div>
        {tours.length ? (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3" data-testid="tour-list">
            {tours.map((tour, n) => <TourCard key={`${tour.start_at ? 'e' : 't'}${tour.id}`} tour={tour} locale={locale} t={t} priority={n < 3} />)}
          </div>
        ) : <p className="mt-10 text-center text-lg text-ink-700">{t.listEmpty}</p>}
      </div>
      <PlanBlock locale={locale} t={t} region={region} places={places} />
    </>
  );
}

/** Under every list: a trip made for the guest, already set to Bangladesh or abroad, with places to start from. */
function PlanBlock({ locale, t, region, places }: { locale: Locale; t: Dict; region?: 'domestic' | 'international'; places: Row[] }) {
  const to = (q?: string, r = region) => { const p = new URLSearchParams(); if (r) p.set('region', r); if (q) p.set('q', q); const x = p.toString(); return `${lp(locale, '/plan-trip')}${x ? `?${x}` : ''}`; };
  const tiles = places.filter((p) => p.cover_image).slice(0, 6);
  return (
    <section className="bg-forest-950 text-white" data-testid="plan-block">
      <div className="container-x py-12 md:py-16">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="max-w-xl">
            <h2 className="text-3xl font-bold md:text-4xl">{region === 'international' ? t.planAbroadTitle : region === 'domestic' ? t.planBdTitle : t.planAnyTitle}</h2>
            <p className="mt-3 text-white/80">{t.planBlockText}</p>
          </div>
          <Link href={to()} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-ember-600 px-7 py-3.5 font-bold transition-colors hover:bg-ember-700">{t.planTrip}<ArrowRight aria-hidden className="size-5" /></Link>
        </div>
        {tiles.length ? (
          <ul className="scroll-rail -mx-1 mt-8 auto-cols-[44%] gap-3 px-1 sm:auto-cols-[30%] lg:auto-cols-[minmax(0,1fr)]">
            {tiles.map((p) => (
              <li key={p.id}>
                <Link href={to(pick(p, 'name', locale), p.region === 'international' ? 'international' : 'domestic')} className="group relative block overflow-hidden rounded-2xl">
                  <Img src={p.cover_image} alt="" sizes="(min-width:1024px) 15vw, 44vw" className="aspect-[4/5]" imgClassName="transition-transform duration-700 group-hover:scale-105" />
                  <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
                  <span className="absolute inset-x-3.5 bottom-3 text-lg font-bold leading-tight">{pick(p, 'name', locale)}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  );
}
