import Link from 'next/link';
import { PageHero } from './misc';
import { TourCard } from './cards';
import { listTours } from '@/lib/repos/content';
import { digits, lp, type Locale } from '@/lib/i18n';
import type { Dict } from '@/lib/dictionary';
import { cn } from '@/lib/cn';

type Cat = 'domestic' | 'international' | 'offbeat' | undefined;

/** Shared listing for /tours and the three category pages. Filters are plain links (crawlable, no JS needed). */
export async function ToursListing({ locale, t, category, sort, title, intro, image, basePath }: { locale: Locale; t: Dict; category: Cat; sort?: string; title: string; intro?: string | null; image?: string | null; basePath: string }) {
  const tours = await listTours({ category, sort });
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
          <div className="flex items-center gap-3 text-sm">
            <span className="text-ink-500">{digits(tours.length, locale)} {t.results}</span>
            <span aria-hidden className="h-4 w-px bg-sand-300" />
            <span className="text-ink-500">{t.sortBy}:</span>
            {sorts.map((s) => (
              <Link key={s.v} href={`${lp(locale, basePath)}${s.v ? `?sort=${s.v}` : ''}`} aria-current={(sort || '') === s.v ? 'true' : undefined}
                className={cn('font-medium', (sort || '') === s.v ? 'text-forest-900 underline underline-offset-4' : 'text-ink-500 hover:text-forest-800')}>
                {s.label}
              </Link>
            ))}
          </div>
        </div>
        {tours.length ? (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {tours.map((tour, n) => <TourCard key={tour.id} tour={tour} locale={locale} t={t} priority={n < 3} />)}
          </div>
        ) : (
          <div className="mt-10 rounded-[var(--radius-card)] border border-dashed border-sand-300 p-10 text-center">
            <p className="mx-auto max-w-lg text-ink-700">{t.customTripText}</p>
            <Link href={lp(locale, '/plan-trip')} className="mt-5 inline-block rounded-md bg-forest-800 px-5 py-3 font-semibold text-white">{t.planTrip}</Link>
          </div>
        )}
      </div>
    </>
  );
}
