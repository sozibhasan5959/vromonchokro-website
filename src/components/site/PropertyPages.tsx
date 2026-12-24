import { notFound } from 'next/navigation';
import { BedDouble, Clock, Hotel, MapPin, MessageCircle, Phone, Users } from 'lucide-react';
import { PageHero, Html, JsonLd, breadcrumbLd, Breadcrumbs } from './misc';
import { PhotoMosaic } from './Gallery';
import { AmenityItem } from './amenity-icon';
import { QuestionForm } from './QuestionForm';
import { PropertyCard } from './cards';
import { BookingAside } from './BookingAside';
import { getPageSeo, getProperty, listProperties } from '@/lib/repos/content';
import { digits, formatMoney, isFallback, lines, lp, parseJson, pick, type Locale } from '@/lib/i18n';
import type { Dict } from '@/lib/dictionary';
import { siteUrl, absUrl, excerpt } from '@/lib/seo';
import type { Row } from '@/lib/repos/content';
import { query } from '@/lib/db';
import { lowestPerPerson, pricingOf } from '@/lib/room-pricing';
import { StayBooker } from './StayBooker';
import { HouseboatView } from './HouseboatView';

type Type = 'resort' | 'houseboat';
const pathOf = (type: Type) => (type === 'houseboat' ? '/houseboats' : '/resorts');

export async function PropertyListing({ type, locale, t }: { type: Type; locale: Locale; t: Dict }) {
  const [items, seo] = await Promise.all([listProperties(type), getPageSeo(type === 'houseboat' ? 'houseboats' : 'resorts')]);
  const title = pick(seo, 'title', locale) || (type === 'houseboat' ? t.houseboats : t.resorts);
  return (
    <>
      <PageHero locale={locale} title={title} intro={pick(seo, 'description', locale)} image={seo?.og_image} crumbs={[{ label: t.breadcrumbHome, href: '/' }, { label: title }]} />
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
  // Rooms set up in ERP > Rooms & photos turn the page into a room-by-room booking page.
  const roomRows = await query<Record<string, string | number | null>>('SELECT * FROM property_rooms WHERE property_id = ? AND is_active = 1', [p.id]).catch(() => []);
  // Lowest price on the page: per-person rooms count with their lowest price per person, the rest per night.
  const prices = roomRows.map((r) => { const pr = pricingOf(r); return pr.mode === 'person' ? lowestPerPerson(pr) : Number(r.price_per_night || p.price_from || 0); }).filter((x) => x > 0);
  const stats = { n: roomRows.length, minp: prices.length ? Math.min(...prices) : null };
  const hasRooms = stats.n > 0;
  const base = siteUrl(settings.seo);
  const content = pick(p, 'content', locale);
  const images = [p.cover_image, ...gallery].filter((x, n, a): x is string => !!x && a.indexOf(x) === n);
  const amenities = lines(pick(p, 'amenities', locale));
  const location = pick(p, 'location', locale);
  const quick = [
    location ? { icon: <MapPin />, label: t.location, value: location } : null,
    p.check_in ? { icon: <Clock />, label: t.checkIn, value: p.check_in } : null,
    p.check_out ? { icon: <Clock />, label: t.checkOut, value: p.check_out } : null,
    hasRooms ? { icon: <BedDouble />, label: t.rooms, value: t.stayRoomTypes.replace('{n}', digits(Number(stats!.n), locale)) }
      : p.rooms ? { icon: <BedDouble />, label: t.rooms, value: digits(p.rooms, locale) } : null,
    p.max_guests ? { icon: <Users />, label: t.maxGuests, value: digits(p.max_guests, locale) } : null,
  ].filter(Boolean) as { icon: React.ReactNode; label: string; value: string }[];
  const fromPrice = hasRooms && stats?.minp ? formatMoney(Number(stats.minp), p.currency || 'BDT', locale) : formatMoney(p.price_from, p.currency || 'BDT', locale);
  const wa = `https://wa.me/${b.whatsapp}?text=${encodeURIComponent(name)}`;
  const nav = [
    hasRooms ? { href: '#availability', label: t.rooms } : null,
    content ? { href: '#overview', label: t.overview } : null,
    amenities.length ? { href: '#amenities', label: t.amenities } : null,
    facts.length || p.check_in || p.check_out ? { href: '#good-to-know', label: t.pvGoodToKnow } : null,
  ].filter(Boolean) as { href: string; label: string }[];

  const ld = (
    <>
      <JsonLd data={breadcrumbLd(base, locale, crumbs)} />
      <JsonLd data={{
        '@context': 'https://schema.org', '@type': type === 'houseboat' ? 'LodgingBusiness' : 'Resort', name, image: absUrl(base, p.cover_image),
        description: pick(p, 'summary', locale) || excerpt(content, 300), url: `${base}${lp(locale, `${pathOf(type)}/${p.slug}`)}`,
        address: location, telephone: `+88${b.phone_primary}`,
        ...(amenities.length ? { amenityFeature: amenities.map((a) => ({ '@type': 'LocationFeatureSpecification', name: a, value: true })) } : {}),
        ...(p.check_in ? { checkinTime: p.check_in } : {}), ...(p.check_out ? { checkoutTime: p.check_out } : {}),
        ...(p.price_from ? { priceRange: `${p.currency} ${Number(p.price_from)}+` } : {}),
      }} />
    </>
  );
  if (type === 'houseboat') {
    const onboard = parseJson<{ title_bn: string; title_en: string; body_bn: string; body_en: string }[]>(p.onboard, []).filter((x) => x && (x.title_bn || x.title_en || x.body_bn || x.body_en));
    const cabinShots = roomRows.flatMap((r) => parseJson<{ type: string; url: string }[]>(r.media_json as string, [])
      .filter((m) => m && m.type === 'image' && m.url).slice(0, 6).map((m) => ({ src: m.url, label: String((locale === 'en' ? r.name_en || r.name_bn : r.name_bn) || '') })));
    const guests = roomRows.reduce((s, r) => s + (Number(r.max_guests) || 0) * (Number(r.units) || 1), 0) || Number(p.max_guests) || 0;
    const cabins = roomRows.reduce((s, r) => s + (Number(r.units) || 1), 0) || Number(p.rooms) || 0;
    const perPersonFrom = roomRows.some((r) => pricingOf(r).mode === 'person');
    return (
      <HouseboatView p={p} locale={locale} t={t} b={b} name={name} crumbs={crumbs} images={images} cabinShots={cabinShots} content={content}
        amenities={amenities} facts={facts} onboard={onboard} location={location} fromPrice={fromPrice} perPersonFrom={perPersonFrom}
        hasRooms={hasRooms} cabins={cabins} guests={guests} others={others} wa={wa} ld={ld} />
    );
  }

  const info = (
    <div className="min-w-0 space-y-12">
      {content ? (
        <section id="overview" className="scroll-mt-40">
          <h2 className="mb-5 text-2xl font-bold text-forest-950">{t.overview}</h2>
          {isFallback(p, 'content', locale) ? <p className="mb-4 text-sm text-ink-500">{t.translationNote}</p> : null}
          <Html html={content} />
        </section>
      ) : null}
      {amenities.length ? (
        <section id="amenities" className="scroll-mt-40">
          <h2 className="mb-5 text-2xl font-bold text-forest-950">{t.amenities}</h2>
          <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="property-amenities">{amenities.map((a) => <AmenityItem key={a} text={a} />)}</ul>
        </section>
      ) : null}
      {facts.length || p.check_in || p.check_out ? (
        <section id="good-to-know" className="scroll-mt-40">
          <h2 className="mb-5 text-2xl font-bold text-forest-950">{t.pvGoodToKnow}</h2>
          <dl className="grid gap-px overflow-hidden rounded-2xl border border-sand-200 bg-sand-200 sm:grid-cols-2">
            {p.check_in ? <div className="flex justify-between gap-4 bg-white p-4"><dt className="text-ink-500">{t.checkIn}</dt><dd className="font-semibold text-ink-900">{p.check_in}</dd></div> : null}
            {p.check_out ? <div className="flex justify-between gap-4 bg-white p-4"><dt className="text-ink-500">{t.checkOut}</dt><dd className="font-semibold text-ink-900">{p.check_out}</dd></div> : null}
            {facts.map((f, n) => (
              <div key={n} className="flex justify-between gap-4 bg-white p-4"><dt className="text-ink-500">{pick(f as Row, 'label', locale)}</dt><dd className="text-right font-semibold text-ink-900">{f.value}</dd></div>
            ))}
          </dl>
        </section>
      ) : null}
    </div>
  );

  return (
    <>
      <article className="bg-paper pb-24" data-package-view data-property-page={type}>
        <header className="container-x pt-8 md:pt-10">
          <Breadcrumbs locale={locale} items={crumbs} tone="light" />
          <div className="mt-6 flex flex-wrap items-end justify-between gap-6">
            <div className="min-w-0 max-w-3xl">
              <p className="inline-flex items-center gap-1.5 text-sm font-semibold tracking-wide text-ember-600">
                <Hotel aria-hidden className="size-4" />{listLabel}
                {location ? <span className="inline-flex items-center gap-1 font-normal text-ink-600"><span aria-hidden>·</span><MapPin aria-hidden className="size-4" />{location}</span> : null}
              </p>
              <h1 className="mt-2 text-[2rem] font-bold leading-tight text-forest-950 md:text-[2.75rem]">{name}</h1>
              {pick(p, 'summary', locale) ? <p className="mt-3 text-lg leading-relaxed text-ink-700">{pick(p, 'summary', locale)}</p> : null}
            </div>
            {fromPrice ? (
              <div className="flex items-center gap-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-sand-200">
                <p className="leading-tight"><span className="block text-xs text-ink-500">{t.stayFrom}</span><b className="font-display text-2xl text-ember-600">{fromPrice}</b>{hasRooms ? <span className="block text-xs text-ink-500">{t.perNight}</span> : null}</p>
                <a href={hasRooms ? '#availability' : '#enquire'} className="rounded-full bg-ember-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-ember-600/25 hover:bg-ember-700">{hasRooms ? t.stayAvailNow : t.bookNow}</a>
              </div>
            ) : null}
          </div>
          {images.length ? <div className="mt-8"><PhotoMosaic images={images} alt={name} showAllLabel={t.stayShowAll} /></div> : null}
          {quick.length ? (
            <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(11rem,1fr))]">
              {quick.map((f, n) => (
                <div key={n} className="flex items-start gap-3 rounded-2xl bg-white p-4 ring-1 ring-sand-200">
                  <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-xl bg-forest-50 text-forest-700 [&_svg]:size-5">{f.icon}</span>
                  <div className="min-w-0"><dt className="text-xs text-ink-500">{f.label}</dt><dd className="mt-0.5 font-semibold text-forest-950">{f.value}</dd></div>
                </div>
              ))}
            </dl>
          ) : null}
        </header>

        {nav.length > 1 ? (
          <nav aria-label={name} className="sticky top-[4.5rem] z-30 mt-8 border-y border-sand-200 bg-paper/95 backdrop-blur lg:top-20 xl:top-24">
            <ul className="container-x flex gap-6 overflow-x-auto text-sm font-semibold text-ink-700">
              {nav.map((x) => <li key={x.href}><a href={x.href} className="block whitespace-nowrap border-b-2 border-transparent py-3.5 hover:border-ember-500 hover:text-forest-950">{x.label}</a></li>)}
            </ul>
          </nav>
        ) : null}

        {hasRooms ? (
          <>
            <div className="container-x pt-10"><StayBooker slug={p.slug} locale={locale} t={t} holdMinutes={30} /></div>
            <div className="container-x grid gap-12 pt-16 lg:grid-cols-[minmax(0,1fr)_23rem] lg:gap-16">
              {info}
              <aside>
                <div className="rounded-3xl border border-sand-200 bg-white p-6 lg:sticky lg:top-40" data-testid="property-help">
                  <h2 className="text-lg font-bold text-forest-950">{t.pvHelpTitle}</h2>
                  <p className="mt-1 text-sm text-ink-600">{t.pvHelpText}</p>
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <a href={`tel:${b.phone_primary}`} className="flex items-center justify-center gap-2 rounded-full border border-sand-300 py-2.5 text-sm font-semibold text-forest-900 hover:border-forest-700"><Phone aria-hidden className="size-4" />{t.call}</a>
                    <a href={wa} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 rounded-full border border-sand-300 py-2.5 text-sm font-semibold text-forest-900 hover:border-forest-700"><MessageCircle aria-hidden className="size-4" />{t.whatsapp}</a>
                  </div>
                  <QuestionForm locale={locale} t={t} itemType={type} itemSlug={p.slug} itemTitle={name} whatsapp={b.whatsapp} />
                </div>
              </aside>
            </div>
          </>
        ) : (
          <div className="container-x grid gap-12 pt-10 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-16">
            {info}
            <aside><BookingAside locale={locale} t={t} price={p.price_from} currency={p.currency} priceNote={pick(p, 'price_note', locale)} itemType={type} itemSlug={p.slug} itemTitle={name} phone={b.phone_primary} whatsapp={b.whatsapp} kind="property" /></aside>
          </div>
        )}

        {others.length ? (
          <section className="mt-20 border-t border-sand-200 pt-14">
            <div className="container-x">
              <h2 className="mb-8 text-xl font-bold text-forest-950">{t.related}</h2>
              <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">{others.map((o) => <PropertyCard key={o.id} p={o} locale={locale} t={t} />)}</div>
            </div>
          </section>
        ) : null}
      </article>
      {ld}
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
