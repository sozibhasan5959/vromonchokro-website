import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CalendarDays, Clock, MapPin, Wallet } from 'lucide-react';
import { Html, JsonLd, breadcrumbLd } from '@/components/site/misc';
import { PackageView, PvSection } from '@/components/site/PackageView';
import { BookingAside } from '@/components/site/BookingAside';
import { getEvent } from '@/lib/repos/content';
import { ctx } from '@/lib/page';
import { formatDate, formatMoney, isFallback, isLocale, lp, pick } from '@/lib/i18n';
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

  const money = formatMoney(ev.price_from as number, ev.currency, locale);
  const dates = `${formatDate(ev.start_at, locale, true)}${ev.end_at ? ` – ${formatDate(ev.end_at, locale, true)}` : ''}`;

  return (
    <>
      <PackageView
        locale={locale} crumbs={crumbs} eyebrow={past ? `${t.events} · ${t.past}` : t.events} title={title} summary={pick(ev, 'summary', locale)}
        images={ev.cover_image ? [ev.cover_image] : []} viewAllLabel={t.viewPhotos}
        notice={past ? <p role="note" className="mt-6 max-w-3xl rounded-xl border border-sand-300 bg-sand-100 p-4 text-ink-700">{t.eventEnded}</p> : null}
        facts={[
          { icon: <CalendarDays />, label: t.starts, value: dates },
          { icon: <Clock />, label: t.duration, value: pick(ev, 'duration', locale) },
          { icon: <MapPin />, label: t.location, value: pick(ev, 'location', locale) },
          ...(money ? [{ icon: <Wallet />, label: t.startsFrom, value: money }] : []),
        ].filter((f) => f.value)}
        aside={<BookingAside locale={locale} t={t} price={ev.price_from} currency={ev.currency} priceNote={pick(ev, 'price_note', locale)} itemType="event" itemSlug={ev.slug} itemTitle={title} phone={b.phone_primary} whatsapp={b.whatsapp}
          closed={past || !ev.booking_open ? t.eventEnded : null} />}
      >
        {content ? (
          <PvSection title={t.overview}>
            {isFallback(ev, 'content', locale) ? <p className="mb-4 text-sm text-ink-500">{t.translationNote}</p> : null}
            <Html html={content} />
          </PvSection>
        ) : null}
      </PackageView>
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
