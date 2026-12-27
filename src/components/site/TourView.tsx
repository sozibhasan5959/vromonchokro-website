import type { ReactNode } from 'react';
import { Clock, MapPin, Tag, Users, Wallet } from 'lucide-react';
import { Breadcrumbs, Html, ListBlock } from './misc';
import { notInHtml } from './PackageView';
import { TourCard } from './cards';
import { EnquiryForm } from './EnquiryForm';
import { EnquiryToggle } from './EnquiryToggle';
import { TourBooker, type TourPick } from './TourBooker';
import { BoatGallery, HouseboatHero } from './HouseboatParts';
import { h2Cls, HelpPanel, SectionNav, StatRow, type Stat } from './DetailParts';
import { digits, formatMoney, isFallback, lines, lp, parseJson, pick, type Locale } from '@/lib/i18n';
import { daysAway, parsePackages } from '@/lib/tour-packages';
import type { Dict } from '@/lib/dictionary';
import type { Row } from '@/lib/repos/content';

type Day = { title_bn?: string; title_en?: string; body_bn?: string; body_en?: string };

/**
 * The page of a tour package (international, domestic or offbeat), in the same design as houseboats and resorts:
 * photo slider hero, key numbers, packages with prices and the booking card, details, day plan, gallery and help.
 */
export function TourView({ tour, locale, t, b, title, crumbs, listHref, catLabel, related, payNext, ld }: {
  tour: Row; locale: Locale; t: Dict; b: Row; title: string; crumbs: { label: string; href?: string }[]; listHref: string; catLabel: string; related: Row[]; payNext: boolean; ld: ReactNode;
}) {
  const en = locale === 'en';
  const n = (x: number) => digits(x, locale);
  const content = pick(tour, 'content', locale);
  const highlights = lines(pick(tour, 'highlights', locale));
  const inclusions = notInHtml(lines(pick(tour, 'inclusions', locale)), content);
  const exclusions = notInHtml(lines(pick(tour, 'exclusions', locale)), content);
  const itinerary = parseJson<Day[]>(tour.itinerary, []);
  const images = [tour.cover_image, ...parseJson<string[]>(tour.gallery, [])].filter((x, i, a): x is string => !!x && a.indexOf(x) === i);
  const packs = parsePackages(tour.packages);
  const packName = (p: (typeof packs)[number]) => (en ? p.name_en : p.name_bn);
  const packShots = packs.flatMap((p) => p.images.map((src) => ({ src, label: packName(p) })));
  const duration = pick(tour, 'duration', locale), location = pick(tour, 'location', locale), priceNote = pick(tour, 'price_note', locale);
  const own = Number(tour.price_from) > 0 ? Number(tour.price_from) : null;
  // No packages set: the tour itself is the one package, so every tour is booked the same way.
  const picks: TourPick[] = packs.length
    ? packs.map((p) => ({ item: `tour:${tour.slug}#${p.key}`, name: packName(p), price: p.price, images: p.images, note: en ? p.note_en || p.note_bn : p.note_bn || p.note_en, includes: en ? (p.includes_en.length ? p.includes_en : p.includes_bn) : p.includes_bn.length ? p.includes_bn : p.includes_en }))
    : [{ item: `tour:${tour.slug}`, name: title, price: own, images, note: '', includes: highlights.slice(0, 6) }];
  const priced = picks.map((p) => p.price).filter((x): x is number => !!x);
  const from = priced.length ? formatMoney(Math.min(...priced), tour.currency, locale) : null;

  const stats = [
    duration ? { icon: <Clock />, label: t.duration, value: duration } : null,
    location ? { icon: <MapPin />, label: t.location, value: location } : null,
    { icon: <Tag />, label: t.category, value: catLabel },
    packs.length > 1 ? { icon: <Users />, label: t.tpPackagePhotos, value: n(packs.length) } : null,
    from ? { icon: <Wallet />, label: t.startsFrom, value: from } : null,
  ].filter(Boolean) as Stat[];
  // One package shows the highlights on its card already.
  const showHighlights = highlights.length > 0 && (packs.length > 0 || highlights.length > 6);
  const nav = [
    { href: '#availability', label: t.tpBook },
    content || showHighlights ? { href: '#about', label: t.tpAbout } : null,
    itinerary.length ? { href: '#plan', label: t.tpPlan } : null,
    inclusions.length || exclusions.length ? { href: '#includes', label: t.tpIncludes } : null,
    images.length + packShots.length ? { href: '#gallery', label: t.hbGallery } : null,
  ].filter(Boolean) as { href: string; label: string }[];

  return (
    <>
      <article className="bg-paper pb-24" data-package-view data-property-page="tour">
        <header className="container-x pt-6 md:pt-8">
          <div className="sr-only sm:not-sr-only sm:mb-3"><Breadcrumbs locale={locale} items={crumbs} tone="light" /></div>
          <HouseboatHero images={images} name={title} summary={pick(tour, 'summary', locale)} location={location} backHref={lp(locale, listHref)}
            price={from} priceNote={priceNote || (from ? t.perPerson : null)} icon={tour.category === 'international' ? 'abroad' : 'tour'}
            labels={{ back: t.tpAll, share: t.share, copied: t.hbLinkCopied, photos: t.hbPhotos, badge: catLabel, from: t.stayFrom, cta: t.tpBook, all: t.hbAll, boat: t.tpTourPhotos, cabins: t.tpPackagePhotos }} />
          <StatRow stats={stats} en={en} />
        </header>

        <SectionNav name={title} items={nav} />

        <div className="container-x pt-10">
          <TourBooker picks={picks} currency={tour.currency || 'BDT'} priceNote={priceNote} away={daysAway(tour.duration_en, tour.duration_bn)} locale={locale} t={t} payNext={payNext}
            enquiry={<EnquiryToggle label={t.bookingEnquiry} title={t.haveQuestion} text={t.haveQuestionText}><EnquiryForm locale={locale} t={t} kind="booking" itemType="tour" itemSlug={String(tour.slug)} itemTitle={title} whatsapp={String(b.whatsapp || '')} showTravelDetails /></EnquiryToggle>} />
        </div>

        <div className="container-x space-y-16 pt-16">
          {content || showHighlights ? (
            <section id="about" className="scroll-mt-40"><h2 className={h2Cls}>{t.tpAbout}</h2>
              <div className="rounded-2xl bg-white p-5 ring-1 ring-sand-200 md:p-8">
                {showHighlights ? <div className={content ? 'mb-8' : ''}><ListBlock title={t.highlights} items={highlights} /></div> : null}
                {content ? <>{isFallback(tour, 'content', locale) ? <p className="mb-3 text-sm text-ink-500">{t.translationNote}</p> : null}<Html html={content} /></> : null}
              </div>
            </section>
          ) : null}

          {itinerary.length ? (
            <section id="plan" className="scroll-mt-40"><h2 className={h2Cls}>{t.tpPlan}</h2>
              <ol className="relative space-y-4 border-l-2 border-sand-300 pl-7 sm:pl-9" data-testid="tour-plan">
                {itinerary.map((d, i) => (
                  <li key={i} className="relative rounded-2xl bg-white p-5 ring-1 ring-sand-200">
                    <span aria-hidden className="absolute -left-[2.8rem] top-4 grid size-8 place-items-center rounded-full bg-forest-950 text-sm font-bold text-amber-200 ring-4 ring-paper sm:-left-[3.3rem]">{n(i + 1)}</span>
                    <h3 className="font-bold text-forest-950">{t.day} {n(i + 1)}: {pick(d as Row, 'title', locale)}</h3>
                    <p className="mt-1.5 whitespace-pre-line text-[15px] leading-relaxed text-ink-700">{pick(d as Row, 'body', locale)}</p>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}

          {inclusions.length || exclusions.length ? (
            <section id="includes" className="scroll-mt-40"><h2 className={h2Cls}>{t.tpIncludes}</h2>
              <div className="grid gap-4 md:grid-cols-2">
                {inclusions.length ? <div className="rounded-2xl bg-white p-5 ring-1 ring-sand-200"><ListBlock title={t.includes} items={inclusions} /></div> : null}
                {exclusions.length ? <div className="rounded-2xl bg-white p-5 ring-1 ring-sand-200"><ListBlock title={t.excludes} items={exclusions} tone="minus" /></div> : null}
              </div>
            </section>
          ) : null}

          {images.length + packShots.length ? (
            <section id="gallery" className="scroll-mt-40"><h2 className={h2Cls}>{t.hbGallery}</h2>
              <BoatGallery boat={images} cabins={packShots} name={title} labels={{ all: t.hbAll, boat: t.tpTourPhotos, cabins: t.tpPackagePhotos }} />
            </section>
          ) : null}

          <HelpPanel locale={locale} t={t} text={t.tpHelpText} itemType="tour" itemSlug={String(tour.slug)} itemTitle={title} phone={String(b.phone_primary || '')} whatsapp={String(b.whatsapp || '')} />
        </div>

        {related.length ? (
          <section className="mt-20 border-t border-sand-200 pt-14">
            <div className="container-x">
              <h2 className="mb-8 text-xl font-bold text-forest-950">{t.related}</h2>
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{related.map((r) => <TourCard key={r.id} tour={r} locale={locale} t={t} />)}</div>
            </div>
          </section>
        ) : null}
      </article>
      {ld}
    </>
  );
}
