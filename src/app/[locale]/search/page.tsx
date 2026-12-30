import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHero } from '@/components/site/misc';
import { SearchDock } from '@/components/site/SearchDock';
import { searchOptions } from '@/lib/search-options';
import { DestinationTile, EventCard, PropertyCard, TourCard, VisaRow } from '@/components/site/cards';
import { listDestinations, listEvents, listProperties, listTours, listVisas } from '@/lib/repos/content';
import { ctx, firstParam } from '@/lib/page';
import { digits, isLocale, lp } from '@/lib/i18n';
import { partText } from '@/lib/site-parts';
import { buildMetadata } from '@/lib/seo';

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? buildMetadata({ locale, path: '/search', title: locale === 'bn' ? 'খুঁজুন' : 'Search', noindex: true }) : {};
}

const norm = (s: string) => s.toLowerCase().normalize('NFC');

export default async function SearchPage({ params, searchParams }: Props) {
  const { locale, t, settings } = await ctx(params);
  const sp = await searchParams;
  const q = (firstParam(sp.q) || '').trim().slice(0, 80);
  const date = firstParam(sp.date) || '';
  const end = /^\d{4}-\d{2}-\d{2}$/.test(firstParam(sp.end) || '') ? firstParam(sp.end)! : '';
  const type = firstParam(sp.type) || '';
  const adults = (firstParam(sp.adults) || '').replace(/\D/g, '').slice(0, 3);
  const children = (firstParam(sp.children) || '').replace(/\D/g, '').slice(0, 3);
  const pax = (firstParam(sp.pax) || '').replace(/\D/g, '').slice(0, 3) || adults;
  const only = (k: string) => !type || type === k;
  const needle = norm(q);
  const match = (...vals: unknown[]) => !needle || vals.some((v) => typeof v === 'string' && norm(v).includes(needle));

  // Small catalogue: filter in memory over cached lists rather than issuing LIKE queries per type.
  const [tours, events, visas, props, dests] = await Promise.all([listTours({}), listEvents({ when: 'upcoming' }), listVisas(), listProperties(), listDestinations({})]);
  const r = {
    dests: only('tour') ? dests.filter((d) => match(d.name_bn, d.name_en, d.summary_bn, d.summary_en)) : [],
    tours: only('tour') ? tours.filter((x) => match(x.title_bn, x.title_en, x.location_bn, x.location_en, x.dest_bn, x.dest_en)) : [],
    events: only('event') ? events.filter((x) => match(x.title_bn, x.title_en, x.location_bn, x.location_en)) : [],
    props: props.filter((x) => (only('resort') && x.type === 'resort') || (only('houseboat') && x.type === 'houseboat')).filter((x) => match(x.name_bn, x.name_en, x.location_bn, x.location_en)),
    visas: only('visa') ? visas.filter((x) => match(x.title_bn, x.title_en, x.country_bn, x.country_en)) : [],
  };
  const total = r.dests.length + r.tours.length + r.events.length + r.props.length + r.visas.length;
  const planHref = `${lp(locale, '/plan-trip')}?${new URLSearchParams({ ...(q && { q }), ...(date && { date }), ...(end && { end }), ...(pax && { pax }), ...(children && { children }) }).toString()}`;
  const allHref = type ? `${lp(locale, '/search')}?${new URLSearchParams({ ...(q && { q }), ...(date && { date }), ...(end && { end }), ...(adults && { adults }), ...(children && { children }), ...(pax && { pax }) }).toString()}` : null;

  return (
    <>
      <PageHero locale={locale} title={q ? `“${q}”` : t.searchResults} crumbs={[{ label: t.breadcrumbHome, href: '/' }, { label: t.searchResults }]}>
        <div className="mt-8"><SearchDock locale={locale} text={partText('search', locale, settings.ui_text?.[locale])} floating={false} options={searchOptions(dests, visas, props, locale)} initial={{ type, q, date, end, adults: adults || pax, children }} /></div>
      </PageHero>
      <div className="container-x space-y-14 py-12">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="text-ink-500" aria-live="polite">{digits(total, locale)} {t.results}</p>
          {allHref ? <Link href={allHref} className="text-sm font-semibold text-forest-700 underline underline-offset-4 hover:text-forest-900">{t.searchAllServices}</Link> : null}
        </div>
        {r.tours.length ? <section><h2 className="mb-6 text-2xl font-bold text-forest-950">{t.tours}</h2><div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{r.tours.map((x) => <TourCard key={x.id} tour={x} locale={locale} t={t} />)}</div></section> : null}
        {r.events.length ? <section><h2 className="mb-6 text-2xl font-bold text-forest-950">{t.upcomingEvents}</h2><div className="grid gap-4 md:grid-cols-2">{r.events.map((x) => <EventCard key={x.id} ev={x} locale={locale} t={t} />)}</div></section> : null}
        {r.dests.length ? <section><h2 className="mb-6 text-2xl font-bold text-forest-950">{t.destinations}</h2><div className="grid grid-cols-2 gap-4 md:grid-cols-4">{r.dests.map((d) => <DestinationTile key={d.id} d={d} locale={locale} t={t} className="aspect-[3/4]" />)}</div></section> : null}
        {r.props.length ? <section><h2 className="mb-6 text-2xl font-bold text-forest-950">{t.houseboats} / {t.resorts}</h2><div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">{r.props.map((x) => <PropertyCard key={x.id} p={x} locale={locale} t={t} />)}</div></section> : null}
        {r.visas.length ? <section><h2 className="mb-2 text-2xl font-bold text-forest-950">{t.visa}</h2><ul className="grid gap-x-10 md:grid-cols-2">{r.visas.map((v) => <VisaRow key={v.id} v={v} locale={locale} t={t} />)}</ul></section> : null}
        <div className="flex flex-col items-start gap-4 rounded-[var(--radius-card)] bg-forest-50 p-6 md:flex-row md:items-center md:justify-between md:p-8">
          <p className="max-w-2xl text-ink-700">{total ? t.customTripText : t.noResults}</p>
          <Link href={planHref} className="shrink-0 rounded-md bg-ember-600 px-5 py-3 font-semibold text-white hover:bg-ember-700">{t.planTrip}</Link>
        </div>
      </div>
    </>
  );
}
