import type { Metadata } from 'next';
import Link from 'next/link';
import { CalendarClock } from 'lucide-react';
import { PageHero } from '@/components/site/misc';
import { EventCard } from '@/components/site/cards';
import { getPageSeo, listEvents } from '@/lib/repos/content';
import { ctx, firstParam } from '@/lib/page';
import { isLocale, lp, pick, pageIntro } from '@/lib/i18n';
import { buildMetadata } from '@/lib/seo';
import { cn } from '@/lib/cn';

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? buildMetadata({ locale, path: '/events', pageKey: 'events' }) : {};
}

export default async function EventsPage({ params, searchParams }: Props) {
  const { locale, t } = await ctx(params);
  const cat = firstParam((await searchParams).category);
  const category = cat === 'domestic' || cat === 'international' ? cat : undefined;
  const [upcoming, past, seo] = await Promise.all([listEvents({ when: 'upcoming', category }), listEvents({ when: 'past', category }), getPageSeo('events')]);
  const title = pick(seo, 'title', locale) || t.events;
  const tabs = [
    { v: undefined, label: t.filterAll },
    { v: 'domestic', label: t.domestic },
    { v: 'international', label: t.international },
  ];
  return (
    <>
      <PageHero locale={locale} title={title} image={seo?.og_image} intro={pageIntro(seo, locale)} crumbs={[{ label: t.breadcrumbHome, href: '/' }, { label: title }]} />
      <div className="container-x py-10 md:py-14">
        <nav className="flex gap-2" aria-label={t.events}>
          {tabs.map((tab) => (
            <Link key={tab.label} href={`${lp(locale, '/events')}${tab.v ? `?category=${tab.v}` : ''}`} aria-current={category === tab.v ? 'page' : undefined}
              className={cn('rounded-full border px-4 py-2 text-sm font-semibold', category === tab.v ? 'border-forest-800 bg-forest-800 text-white' : 'border-sand-300 text-ink-700 hover:border-forest-700')}>{tab.label}</Link>
          ))}
        </nav>

        <section className="mt-10" aria-labelledby="upcoming">
          <h2 id="upcoming" className="text-2xl font-bold text-forest-950">{t.upcomingEvents}</h2>
          {upcoming.length ? (
            <div className="mt-6 grid gap-4 md:grid-cols-2">{upcoming.map((ev) => <EventCard key={ev.id} ev={ev} locale={locale} t={t} />)}</div>
          ) : (
            <div className="mt-6 flex flex-col gap-4 rounded-[var(--radius-card)] border border-dashed border-sand-300 p-8 sm:flex-row sm:items-center">
              <CalendarClock aria-hidden className="size-8 shrink-0 text-forest-700" />
              <p className="flex-1 text-ink-700">{t.noUpcoming}</p>
              <Link href={lp(locale, '/plan-trip')} className="shrink-0 rounded-md bg-forest-800 px-5 py-3 font-semibold text-white">{t.planTrip}</Link>
            </div>
          )}
        </section>

        {past.length ? (
          <section className="mt-16" aria-labelledby="past">
            <h2 id="past" className="text-2xl font-bold text-forest-950">{t.pastEvents}</h2>
            <div className="mt-6 grid gap-4 md:grid-cols-2">{past.map((ev) => <EventCard key={ev.id} ev={ev} locale={locale} t={t} />)}</div>
          </section>
        ) : null}
      </div>
    </>
  );
}
