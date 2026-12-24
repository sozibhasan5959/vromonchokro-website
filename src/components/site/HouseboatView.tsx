import { BedDouble, Clock, MapPin, MessageCircle, Phone, Tag, Users, Wallet } from 'lucide-react';
import type { ReactNode } from 'react';
import { Breadcrumbs, Html } from './misc';
import { amenityIcon } from './amenity-icon';
import { QuestionForm } from './QuestionForm';
import { PropertyCard } from './cards';
import { BookingAside } from './BookingAside';
import { StayBooker } from './StayBooker';
import { BoatGallery, HouseboatHero } from './HouseboatParts';
import { digits, isFallback, lines, lp, pick, type Locale } from '@/lib/i18n';
import { parseDecks } from '@/lib/boat-layout';
import type { Dict } from '@/lib/dictionary';
import type { Row } from '@/lib/repos/content';

type Fact = { label_bn: string; label_en: string; value: string };
type Onboard = { title_bn: string; title_en: string; body_bn: string; body_en: string };

/**
 * A houseboat's own page: photo slider hero, key numbers, the boat layout with live cabin booking,
 * gallery, amenities, quick facts, onboard details and tags. Everything comes from the ERP
 * (Houseboats editor for the boat, Rooms & photos for the cabins and where they sit).
 */
export function HouseboatView(props: {
  p: Row; locale: Locale; t: Dict; b: Row; name: string; crumbs: { label: string; href?: string }[]; images: string[];
  cabinShots: { src: string; label: string }[]; content: string; amenities: string[]; facts: Fact[]; onboard: Onboard[]; location: string;
  fromPrice: string | null; perPersonFrom: boolean; hasRooms: boolean; cabins: number; guests: number; others: Row[]; wa: string; ld: ReactNode;
}) {
  const { p, locale, t, b, name, crumbs, images, cabinShots, content, amenities, facts, onboard, location, fromPrice, perPersonFrom, hasRooms, cabins, guests, others, wa, ld } = props;
  const en = locale === 'en';
  const n = (x: number) => digits(x, locale);
  const tags = lines(pick(p, 'tags', locale));
  const tx = (o: Onboard, k: 'title' | 'body') => (en ? o[`${k}_en`] || o[`${k}_bn`] : o[`${k}_bn`] || o[`${k}_en`]);
  const stay = [p.check_in, p.check_out].filter(Boolean).join(' – ');
  const priceNote = hasRooms ? (perPersonFrom ? `${t.ppPerPerson} · ${t.ppPerNight}` : t.perNight) : pick(p, 'price_note', locale) || null;

  const stats = [
    cabins ? { icon: <BedDouble />, label: t.hbCabins, value: n(cabins) } : null,
    guests ? { icon: <Users />, label: t.maxGuests, value: n(guests) } : null,
    location ? { icon: <MapPin />, label: t.location, value: location } : null,
    stay ? { icon: <Clock />, label: t.hbStay, value: stay } : null,
    fromPrice ? { icon: <Wallet />, label: t.stayFrom, value: fromPrice } : null,
  ].filter(Boolean) as { icon: ReactNode; label: string; value: string }[];

  const quick: { k: string; v: string }[] = [
    ...(p.check_in ? [{ k: t.checkIn, v: String(p.check_in) }] : []),
    ...(p.check_out ? [{ k: t.checkOut, v: String(p.check_out) }] : []),
    ...(cabins ? [{ k: t.hbCabins, v: n(cabins) }] : []),
    ...(guests ? [{ k: t.maxGuests, v: n(guests) }] : []),
    ...(location ? [{ k: t.location, v: location }] : []),
    ...facts.map((f) => ({ k: pick(f as Row, 'label', locale), v: f.value })).filter((f) => f.k || f.v),
  ];

  const nav = [
    { href: '#availability', label: hasRooms ? t.hbBook : t.bookNow },
    images.length + cabinShots.length ? { href: '#gallery', label: t.hbGallery } : null,
    amenities.length ? { href: '#amenities', label: t.amenities } : null,
    quick.length ? { href: '#facts', label: t.hbQuickFacts } : null,
    content || onboard.length ? { href: '#onboard', label: t.hbOnboard } : null,
  ].filter(Boolean) as { href: string; label: string }[];

  const h2 = 'mb-5 flex items-center gap-3 text-2xl font-bold text-forest-950 after:h-px after:flex-1 after:bg-sand-200';

  return (
    <>
      <article className="bg-paper pb-24" data-package-view data-property-page="houseboat">
        <header className="container-x pt-6 md:pt-8">
          <div className="sr-only sm:not-sr-only sm:mb-3"><Breadcrumbs locale={locale} items={crumbs} tone="light" /></div>
          <HouseboatHero images={images} name={name} summary={pick(p, 'summary', locale)} location={location} backHref={lp(locale, '/houseboats')}
            price={fromPrice} priceNote={priceNote}
            labels={{ back: t.hbAllBoats, share: t.share, copied: t.hbLinkCopied, photos: t.hbPhotos, houseboat: t.hbBadge, from: t.stayFrom, cta: hasRooms ? t.hbBook : t.bookNow, all: t.hbAll, boat: t.hbBoatPhotos, cabins: t.hbCabinPhotos }} />
          {stats.length ? (
            <dl className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]" data-testid="hb-stats">
              {stats.map((s, i) => (
                <div key={i} className="flex items-center gap-3 rounded-2xl bg-white p-4 ring-1 ring-sand-200">
                  <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-forest-950 text-amber-200 [&_svg]:size-5">{s.icon}</span>
                  <div className="min-w-0"><dt className={`text-xs font-semibold text-ink-500 ${en ? 'uppercase tracking-wide' : ''}`}>{s.label}</dt><dd className="font-bold leading-snug text-forest-950">{s.value}</dd></div>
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
          <div className="container-x pt-10"><StayBooker slug={String(p.slug)} locale={locale} t={t} holdMinutes={30} boat={{ decks: parseDecks(p.decks) }} /></div>
        ) : (
          <div id="availability" className="container-x grid scroll-mt-40 gap-10 pt-10 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="min-w-0">{content ? <><h2 className={h2}>{t.hbAbout}</h2><Html html={content} /></> : null}</div>
            <aside><BookingAside locale={locale} t={t} price={p.price_from} currency={p.currency} priceNote={pick(p, 'price_note', locale)} itemType="houseboat" itemSlug={String(p.slug)} itemTitle={name} phone={b.phone_primary} whatsapp={b.whatsapp} kind="property" /></aside>
          </div>
        )}

        <div className="container-x space-y-16 pt-16">
          {images.length + cabinShots.length ? (
            <section id="gallery" className="scroll-mt-40"><h2 className={h2}>{t.hbGallery}</h2>
              <BoatGallery boat={images} cabins={cabinShots} name={name} labels={{ all: t.hbAll, boat: t.hbBoatPhotos, cabins: t.hbCabinPhotos }} />
            </section>
          ) : null}

          {amenities.length ? (
            <section id="amenities" className="scroll-mt-40"><h2 className={h2}>{t.amenities}</h2>
              <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4" data-testid="property-amenities">
                {amenities.map((a) => { const I = amenityIcon(a); return (
                  <li key={a} className="flex items-center gap-3 rounded-2xl bg-white p-3.5 text-sm font-semibold text-forest-950 ring-1 ring-sand-200">
                    <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-xl bg-forest-50 text-forest-700"><I className="size-4" /></span>{a}
                  </li>); })}
              </ul>
            </section>
          ) : null}

          {quick.length ? (
            <section id="facts" className="scroll-mt-40"><h2 className={h2}>{t.hbQuickFacts}</h2>
              <dl className="grid overflow-hidden rounded-2xl border border-sand-200 bg-white sm:grid-cols-2 lg:grid-cols-3" data-testid="hb-facts">
                {quick.map((f, i) => <div key={i} className="-mb-px -mr-px flex justify-between gap-4 border-b border-r border-sand-200 px-4 py-3.5"><dt className="text-ink-500">{f.k}</dt><dd className="text-right font-semibold text-forest-950">{f.v}</dd></div>)}
              </dl>
            </section>
          ) : null}

          {(hasRooms && content) || onboard.length ? (
            <section id="onboard" className="scroll-mt-40"><h2 className={h2}>{t.hbOnboard}</h2>
              <div className="grid gap-4 md:grid-cols-2" data-testid="hb-onboard">
                {hasRooms && content ? (
                  <div className="rounded-2xl bg-white p-5 ring-1 ring-sand-200 md:col-span-2">
                    <p className={`mb-2 text-sm font-bold text-ember-600 ${en ? 'uppercase tracking-[.16em] text-xs' : ''}`}>{t.hbAbout}</p>
                    {isFallback(p, 'content', locale) ? <p className="mb-3 text-sm text-ink-500">{t.translationNote}</p> : null}
                    <Html html={content} />
                  </div>
                ) : null}
                {onboard.map((o, i) => (
                  <div key={i} className="rounded-2xl bg-white p-5 ring-1 ring-sand-200">
                    {tx(o, 'title') ? <p className={`mb-2 text-sm font-bold text-ember-600 ${en ? 'uppercase tracking-[.16em] text-xs' : ''}`}>{tx(o, 'title')}</p> : null}
                    <p className="whitespace-pre-line text-[15px] leading-relaxed text-ink-700">{tx(o, 'body')}</p>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {tags.length ? (
            <section aria-label={t.hbTags}>
              <ul className="flex flex-wrap gap-2" data-testid="hb-tags">
                {tags.map((x) => <li key={x} className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-sm font-semibold text-forest-900 ring-1 ring-sand-300"><Tag aria-hidden className="size-3.5 text-ember-600" />{x}</li>)}
              </ul>
            </section>
          ) : null}

          {hasRooms ? (
            <section className="grid gap-6 overflow-hidden rounded-3xl bg-forest-950 p-6 text-white md:grid-cols-[1fr_minmax(0,26rem)] md:p-10" data-testid="property-help">
              <div>
                <h2 className="text-2xl font-bold">{t.pvHelpTitle}</h2>
                <p className="mt-2 max-w-md text-white/75">{t.pvHelpText}</p>
                <div className="mt-5 flex flex-wrap gap-2">
                  <a href={`tel:${b.phone_primary}`} className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-forest-950 hover:bg-sand-100"><Phone aria-hidden className="size-4" />{t.call}</a>
                  <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full bg-white/10 px-5 py-2.5 text-sm font-bold text-white ring-1 ring-white/25 hover:bg-white/20"><MessageCircle aria-hidden className="size-4" />{t.whatsapp}</a>
                </div>
              </div>
              <div className="rounded-2xl bg-white p-5 text-ink-900">
                <QuestionForm locale={locale} t={t} itemType="houseboat" itemSlug={String(p.slug)} itemTitle={name} whatsapp={b.whatsapp} />
              </div>
            </section>
          ) : null}
        </div>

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
