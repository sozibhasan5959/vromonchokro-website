import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CalendarDays, Clock, MapPin } from 'lucide-react';
import { PageHero, Html, JsonLd, breadcrumbLd } from '@/components/site/misc';
import { BookingAside } from '@/components/site/BookingAside';
import { getEvent } from '@/lib/repos/content';
import { ctx } from '@/lib/page';
import { formatDate, isFallback, isLocale, lp, pick } from '@/lib/i18n';
import { buildMetadata, excerpt, siteUrl, absUrl } from '@/lib/seo';

type Props = { params: Promise<{ locale: string; slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const ev = await getEvent(decodeURIComponent(slug));
  if (!ev) return {};
  return buildMetadata({
    locale, path: `/events/${ev.slug}`,
    title: pick(ev, 'seo_title', locale) || pick(ev, 'title', locale),
    description: pick(ev, 'seo_description', locale) || pick(ev, 'summary', locale) || excerpt(pick(ev, 'content', locale)),
    image: ev.og_image || ev.cover_image,
  });
}

/** 'YYYY-MM-DD HH:MM:SS' in Dhaka time -> ISO 8601 with +06:00 offset, as schema.org Event expects. */
const iso = (v?: string | null) => (v ? `${v.replace(' ', 'T')}+06:00` : undefined);

export default async function EventPage({ params }: Props) {
  const { locale, t, settings } = await ctx(params);
  const { slug } = await params;
  const ev = await getEvent(decodeURIComponent(slug));
  if (!ev) notFound();
  const b = settings.business || {};
  const title = pick(ev, 'title', locale);
  const past = Number(ev.is_past) === 1;
  const crumbs = [{ label: t.breadcrumbHome, href: '/' }, { label: t.events, href: '/events' }, { label: title }];
  const base = siteUrl(settings.seo);
  const content = pick(ev, 'content', locale);

  return (
    <>
      <PageHero locale={locale} title={title} image={ev.cover_image} crumbs={crumbs}>
        <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-white/90">
          <li className="flex items-center gap-2"><CalendarDays aria-hidden className="size-4" />{formatDate(ev.start_at, locale, true)}{ev.end_at ? ` – ${formatDate(ev.end_at, locale, true)}` : ''}</li>
          {pick(ev, 'duration', locale) ? <li className="flex items-center gap-2"><Clock aria-hidden className="size-4" />{pick(ev, 'duration', locale)}</li> : null}
          {pick(ev, 'location', locale) ? <li className="flex items-center gap-2"><MapPin aria-hidden className="size-4" />{pick(ev, 'location', locale)}</li> : null}
        </ul>
        {past ? <p className="mt-6 inline-block rounded-md bg-white/15 px-4 py-2 font-semibold">{t.past}</p> : null}
      </PageHero>
      <div className="container-x grid gap-12 py-12 pb-28 lg:grid-cols-[1fr_24rem] lg:py-16">
        <div className="min-w-0 space-y-8">
          {past ? <p role="note" className="rounded-[var(--radius-card)] border border-sand-300 bg-sand-100 p-5 text-ink-700">{t.eventEnded}</p> : null}
          {pick(ev, 'summary', locale) ? <p className="text-xl text-ink-700">{pick(ev, 'summary', locale)}</p> : null}
          {content ? (
            <section>
              {isFallback(ev, 'content', locale) ? <p className="mb-4 text-sm text-ink-500">{t.translationNote}</p> : null}
              <Html html={content} />
            </section>
          ) : null}
        </div>
        <aside>
          <BookingAside locale={locale} t={t} price={ev.price_from} currency={ev.currency} priceNote={pick(ev, 'price_note', locale)} itemType="event" itemSlug={ev.slug} itemTitle={title} phone={b.phone_primary} whatsapp={b.whatsapp}
            closed={past || !ev.booking_open ? t.eventEnded : null} />
        </aside>
      </div>
      <JsonLd data={breadcrumbLd(base, locale, crumbs)} />
      <JsonLd data={{
        '@context': 'https://schema.org', '@type': 'Event', name: title, startDate: iso(ev.start_at), endDate: iso(ev.end_at),
        eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
        location: { '@type': 'Place', name: pick(ev, 'location', locale), address: pick(ev, 'location', locale) },
        image: absUrl(base, ev.cover_image), description: pick(ev, 'summary', locale) || excerpt(content, 300),
        organizer: { '@type': 'Organization', name: pick(b, 'name', locale), url: base },
        ...(ev.price_from ? { offers: { '@type': 'Offer', price: Number(ev.price_from), priceCurrency: ev.currency, url: `${base}${lp(locale, `/events/${ev.slug}`)}`, availability: past ? 'https://schema.org/SoldOut' : 'https://schema.org/InStock', validFrom: iso(ev.created_at) } } : {}),
      }} />
    </>
  );
}
