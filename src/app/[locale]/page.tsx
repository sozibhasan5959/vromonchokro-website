import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Anchor, ShieldCheck, Compass as CompassIcon, MapPinned, CalendarCheck, CalendarClock, FileCheck2, Phone } from 'lucide-react';
import { RegionTabs } from '@/components/site/RegionTabs';
import { HeroSlider } from '@/components/site/HeroSlider';
import { heroConfig, heroPoster, heroVideo } from '@/lib/hero';
import { SearchDock } from '@/components/site/SearchDock';
import { searchOptions } from '@/lib/search-options';
import { SectionHead } from '@/components/site/SectionHead';
import { PackageFilter } from '@/components/site/PackageFilter';
import { DestinationTile, EventCard, PostCard, PropertyCard, TourCard, VisaRow } from '@/components/site/cards';
import { FaqList, JsonLd } from '@/components/site/misc';
import { NewsletterForm } from '@/components/site/NewsletterForm';
import { LightboxScope } from '@/components/site/Lightbox';
import { Img } from '@/components/site/Img';
import { CImage } from '@/components/site/CImage';
import { OfferCampaign, OfferCard } from '@/components/site/Offers';
import { MemoryCard } from '@/components/site/Memories';
import { MovingRail } from '@/components/site/MovingRail';
import { allReviews, isTextReview, ReviewCard } from '@/components/site/Reviews';
import { ReviewButton } from '@/components/site/ReviewForm';
import { reviewLabels } from '@/lib/review-labels';
import { openingHours } from '@/lib/hours';
import { partText } from '@/lib/site-parts';
import { ReelTile, VideoPlayer } from '@/components/site/VideoPlayer';
import { ShareBar } from '@/components/site/ShareBar';
import { parseVideo } from '@/lib/video';
import { dhakaToday } from '@/lib/dates';
import { cn } from '@/lib/cn';
import {
  getHomeSections, getHeroSlides, listDestinations, listEvents, listFaqs, listGallery, listPosts, listProperties,
  listTestimonials, listTours, listVisas, listOffers, listMemories, type Row,
} from '@/lib/repos/content';
import { ctx } from '@/lib/page';
import { digits, lp, pick, type Locale } from '@/lib/i18n';
import type { Dict } from '@/lib/dictionary';
import { siteUrl, absUrl } from '@/lib/seo';

type S = Row;
type P = { s: S; locale: Locale; t: Dict };
const head = (s: S, locale: Locale) => ({
  title: pick(s, 'heading', locale),
  subtitle: pick(s, 'subheading', locale),
  href: s.button_url ? lp(locale, s.button_url) : null,
  linkLabel: pick(s, 'button_label', locale),
});

function MoreLink({ href, label, tone = 'light' }: { href?: string | null; label?: string | null; tone?: 'light' | 'dark' }) {
  if (!href || !label) return null;
  return (
    <div className="mt-10 text-center">
      <Link href={href} className={cn('group inline-flex items-center gap-2 border-b pb-0.5 font-semibold', tone === 'dark' ? 'border-white/40 text-white hover:border-white' : 'border-forest-700/30 text-forest-800 hover:border-forest-800')}>
        {label}<ArrowRight aria-hidden className="size-4 transition-transform group-hover:translate-x-1" />
      </Link>
    </div>
  );
}

/** One place abroad, one in Bangladesh, and so on until both lists are used up. */
const mix = (a: Row[], b: Row[]) => Array.from({ length: Math.max(a.length, b.length) }, (_, i) => [a[i], b[i]]).flat().filter(Boolean);
const railLabels = (t: Dict) => ({ prev: t.railPrev, next: t.railNext, pause: t.railPause, play: t.railPlay });

async function Destinations({ s, locale, t }: P) {
  const all = await listDestinations({});
  if (!all.length) return null;
  const home = all.filter((d) => d.region !== 'international');
  const abroad = all.filter((d) => d.region === 'international');
  const rail = (items: Row[], label: string) => (
    <MovingRail label={label} labels={railLabels(t)} itemClass="w-[15.5rem] shrink-0 sm:w-[17.5rem] xl:w-[19rem]"
      items={items.map((d) => <DestinationTile key={d.id} d={d} locale={locale} t={t} sizes="19rem" className="aspect-[3/4]" />)} />
  );
  const tabs = [
    { key: 'all', label: t.homeDestAll, items: mix(abroad, home) },
    { key: 'bd', label: t.homeDestBd, items: home },
    { key: 'intl', label: t.homeDestAbroad, items: abroad },
  ].filter((x) => x.items.length);
  return (
    <section className="border-y border-sand-200 bg-white py-16 md:py-20">
      <div className="container-x">
        <SectionHead {...head(s, locale)} center kicker={t.homeDestKicker} />
      </div>
      <RegionTabs label={t.homeDestRegion} tabs={tabs.map((x) => ({ key: x.key, label: x.label, count: digits(x.items.length, locale), content: rail(x.items, x.label) }))} />
      <MoreLink href={head(s, locale).href} label={head(s, locale).linkLabel} />
    </section>
  );
}

async function ToursBlock({ locale, t, category }: P & { category: 'domestic' | 'international' }) {
  // One "Find your perfect getaway" grid for every package; the second tours section is folded into it.
  if (category === 'international') return null;
  const tours = await listTours({});
  if (!tours.length) return null;
  const chipFor = (tour: Row) => `d:${tour.dest_slug || tour.category}`;
  const chips: { key: string; label: string }[] = [];
  const seen = new Set<string>();
  for (const tour of tours) {
    for (const [key, label] of [[`c:${tour.category}`, tour.category === 'international' ? t.international : tour.category === 'offbeat' ? t.offbeat : t.domestic], [chipFor(tour), pick(tour, 'dest', locale) || pick(tour, 'location', locale)]] as [string, string][]) {
      if (label && !seen.has(key)) { seen.add(key); chips.push({ key, label }); }
    }
  }
  // Category chips only help when there is more than one category.
  const cats = chips.filter((c) => c.key.startsWith('c:'));
  const shown = cats.length > 1 ? chips : chips.filter((c) => !c.key.startsWith('c:'));
  return (
    <section className="py-20 md:py-24">
      <div className="container-x">
        <SectionHead center kicker={t.homeToursKicker} title={t.homeToursTitle} subtitle={t.homeToursSub} />
        <PackageFilter allLabel={t.homeToursAll} chips={shown} tags={tours.map((tour) => [`c:${tour.category}`, chipFor(tour)])}>
          {tours.map((tour, n) => <TourCard key={tour.id} tour={tour} locale={locale} t={t} priority={n < 3} />)}
        </PackageFilter>
        <MoreLink href={lp(locale, '/tours')} label={t.homeToursBrowse} />
      </div>
    </section>
  );
}

async function River({ s, locale }: P) {
  const photos = await listGallery('photo', 5);
  return (
    <section className="relative overflow-hidden bg-river-800 py-20 text-white md:py-28">
      <svg aria-hidden className="absolute inset-x-0 top-0 h-16 w-full text-paper" viewBox="0 0 1440 64" preserveAspectRatio="none"><path fill="currentColor" d="M0 0h1440v20c-120 18-240 30-360 30S840 30 720 30 480 50 360 50 120 38 0 20z" /></svg>
      <div className="container-x grid items-center gap-12 lg:grid-cols-[1fr_1.1fr]">
        <div>
          <Anchor aria-hidden className="size-8 text-river-100" />
          <h2 className="mt-4 text-[2.1rem] font-bold md:text-[2.9rem]">{pick(s, 'heading', locale)}</h2>
          <p className="mt-5 max-w-xl text-lg text-river-50/85">{pick(s, 'subheading', locale)}</p>
          {s.button_url ? (
            <Link href={lp(locale, s.button_url)} className="mt-8 inline-flex items-center gap-2 rounded-md bg-white px-5 py-3 font-semibold text-river-800 hover:bg-river-50">
              {pick(s, 'button_label', locale)}<ArrowUpRight aria-hidden className="size-4" />
            </Link>
          ) : null}
        </div>
        {photos.length ? (
          <LightboxScope className="grid h-[26rem] grid-cols-6 grid-rows-6 gap-2 md:h-[32rem]">
            {photos.slice(0, 5).map((p, n) => (
              <button key={p.id} type="button" data-zoom={p.image} data-zoom-alt={pick(p, 'title', locale)} aria-label={pick(p, 'title', locale) || 'Photo'}
                className={cn('group relative cursor-zoom-in overflow-hidden rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white', ['col-span-4 row-span-4', 'col-span-2 row-span-3', 'col-span-2 row-span-3', 'col-span-2 row-span-2', 'col-span-2 row-span-2'][n])}>
                <Img src={p.image} alt={pick(p, 'title', locale)} sizes="(min-width:1024px) 25vw, 50vw" className="absolute inset-0" imgClassName="transition-transform duration-700 group-hover:scale-105" />
              </button>
            ))}
          </LightboxScope>
        ) : null}
      </div>
    </section>
  );
}

async function Events({ s, locale, t }: P) {
  const upcoming = await listEvents({ when: 'upcoming', limit: s.max_items });
  return (
    <section className="py-20 md:py-28">
      <div className="container-x">
        <SectionHead {...head(s, locale)} />
        {upcoming.length ? (
          <div className="grid gap-4 md:grid-cols-2">{upcoming.map((ev) => <EventCard key={ev.id} ev={ev} locale={locale} t={t} />)}</div>
        ) : (
          <div className="flex flex-col gap-5 rounded-[var(--radius-card)] border border-dashed border-sand-300 p-8 md:flex-row md:items-center md:justify-between">
            <div className="flex gap-4">
              <CalendarClock aria-hidden className="size-8 shrink-0 text-forest-700" />
              <p className="max-w-2xl text-ink-700">{t.noUpcoming}</p>
            </div>
            <div className="flex shrink-0 gap-3">
              <Link href={lp(locale, '/events')} className="rounded-md border border-sand-300 px-4 py-2.5 font-semibold text-forest-900 hover:border-forest-700">{t.pastEvents}</Link>
              <Link href={lp(locale, '/plan-trip')} className="rounded-md bg-forest-800 px-4 py-2.5 font-semibold text-white hover:bg-forest-900">{t.planTrip}</Link>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/** Custom tour: type or pick a place here, the rest of the trip is put together on /plan-trip. */
async function DreamTour({ s, locale, t }: P) {
  const places = (await listDestinations({})).filter((d) => d.cover_image);
  const pics = s.image ? [{ id: 0, cover_image: s.image }, ...places] : places;
  const to = (q: string) => `${lp(locale, '/plan-trip')}?q=${encodeURIComponent(q)}`;
  const spots = ['left-[2%] top-[34%] w-[38%]', 'left-[36%] top-0 w-[34%]', 'right-0 top-[40%] w-[40%]'];
  return (
    <section className="overflow-hidden border-y border-sand-200 bg-white py-16 md:py-24" data-testid="dream-section">
      <div className="container-x grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
        <div>
          <p className="mb-3 text-sm font-bold text-ember-700">{t.homeDreamKicker}</p>
          <h2 className="text-[1.9rem] font-bold text-forest-950 md:text-[2.75rem]">{pick(s, 'heading', locale)}</h2>
          <p className="mt-4 max-w-xl text-lg text-ink-700">{pick(s, 'subheading', locale)}</p>
          <form action={lp(locale, '/plan-trip')} className="mt-8 max-w-xl">
            <label htmlFor="dream-q" className="mb-2 block font-semibold text-forest-950">{t.homeDreamAsk}</label>
            <div className="flex flex-col gap-2 rounded-2xl border border-sand-300 bg-paper p-2 focus-within:border-forest-700 sm:flex-row">
              <span className="flex flex-1 items-center gap-2 px-3"><MapPinned aria-hidden className="size-5 shrink-0 text-forest-700" /><input id="dream-q" name="q" maxLength={120} placeholder={t.homeDreamPh} className="h-12 w-full bg-transparent text-lg outline-none" /></span>
              <button className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-ember-600 px-6 font-bold text-white hover:bg-ember-700">{pick(s, 'button_label', locale) || t.planTrip}<ArrowRight aria-hidden className="size-4" /></button>
            </div>
          </form>
          {places.length ? (
            <p className="mt-5 flex max-w-xl flex-wrap items-center gap-x-4 gap-y-1 text-ink-500">{t.homeDreamOr}{places.slice(0, 6).map((d) => <Link key={d.id} href={to(pick(d, 'name', locale))} className="py-1 font-semibold text-forest-800 underline decoration-forest-200 underline-offset-4 hover:decoration-forest-800">{pick(d, 'name', locale)}</Link>)}</p>
          ) : null}
        </div>
        {pics.length >= 3 ? (
          <div aria-hidden className="relative mx-auto aspect-[5/4] w-full max-w-[560px]">
            <svg viewBox="0 0 500 400" className="absolute inset-0 size-full" fill="none"><path d="M96 235 C130 90 210 60 265 85 S380 250 405 262" stroke="#1d2142" strokeWidth="2.5" strokeDasharray="2 11" strokeLinecap="round" /></svg>
            {pics.slice(0, 3).map((d, i) => (
              <span key={d.id} className={cn('absolute aspect-square overflow-hidden rounded-full border-[6px] border-white shadow-[0_18px_40px_-18px_rgba(18,21,48,.55)]', spots[i])}><CImage src={d.cover_image} alt="" fill sizes="240px" className="object-cover" /></span>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}

async function Properties({ s, locale, t, type }: P & { type: 'resort' | 'houseboat' }) {
  const items = await listProperties(type, s.max_items);
  if (!items.length) return null;
  const dark = type === 'houseboat';
  const grid = `grid gap-6 sm:grid-cols-2 ${items.length >= 4 ? 'lg:grid-cols-4' : items.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-2'}`;
  return (
    <section className={dark ? 'bg-forest-900 py-20 text-white md:py-24' : 'py-20 md:py-24'}>
      <div className="container-x">
        <SectionHead {...head(s, locale)} tone={dark ? 'dark' : 'light'} kicker={dark ? t.homeHouseboatKicker : t.homeResortKicker} />
        <div className={grid}>
          {items.map((p) => (
            <div key={p.id} className={cn('rounded-2xl p-3', dark ? 'bg-white/[0.04] ring-1 ring-white/10 [&_h3]:text-white [&_p]:text-white/70 [&_span]:text-white/80' : 'border border-sand-200 bg-white')}>
              <PropertyCard p={p} locale={locale} t={t} wide={items.length <= 2} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

async function Visa({ s, locale, t, phone }: P & { phone: string }) {
  const visas = await listVisas(s.max_items);
  if (!visas.length) return null;
  const points = [[t.homeVisaP1Title, t.homeVisaP1Text], [t.homeVisaP2Title, t.homeVisaP2Text], [t.homeVisaP3Title, t.homeVisaP3Text]];
  return (
    <section className="py-20 md:py-24">
      <div className="container-x">
        <div className="relative mb-14 overflow-hidden rounded-3xl bg-gradient-to-br from-forest-900 via-forest-950 to-[#272c57] p-7 text-white md:p-12">
          <div aria-hidden className="absolute -right-24 -top-24 size-72 rounded-full bg-ember-600/20 blur-3xl" />
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-forest-100"><FileCheck2 aria-hidden className="size-3.5" />{t.homeVisaBadge}</span>
          <h2 className="mt-4 max-w-2xl text-[1.9rem] font-bold leading-tight md:text-[2.6rem]">{t.homeVisaTitle}</h2>
          <p className="mt-3 max-w-2xl text-white/75">{pick(s, 'subheading', locale)}</p>
          <ul className="mt-8 grid gap-3 md:grid-cols-3">
            {points.map(([title, text]) => (
              <li key={title} className="rounded-xl border border-white/10 bg-white/[0.06] p-4">
                <p className="font-semibold text-white">{title}</p>
                <p className="mt-1 text-sm text-white/65">{text}</p>
              </li>
            ))}
          </ul>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={lp(locale, '/visa')} className="inline-flex items-center gap-2 rounded-xl bg-ember-600 px-5 py-3 font-semibold text-white hover:bg-ember-700">{t.homeVisaAll}<ArrowUpRight aria-hidden className="size-4" /></Link>
            {phone ? <a href={`tel:+88${phone}`} className="inline-flex items-center gap-2 rounded-xl border border-white/25 px-5 py-3 font-semibold text-white hover:bg-white/10"><Phone aria-hidden className="size-4" />{t.homeVisaCall} {phone}</a> : null}
          </div>
        </div>
        <SectionHead title={pick(s, 'heading', locale)} href={head(s, locale).href} linkLabel={head(s, locale).linkLabel} />
        <ul className="grid gap-x-12 md:grid-cols-2">{visas.map((v) => <VisaRow key={v.id} v={v} locale={locale} t={t} />)}</ul>
      </div>
    </section>
  );
}

function WhyUs({ s, locale, t, settings }: P & { settings: Row }) {
  const b = settings.business || {};
  // Every point is a verifiable fact about the business, editable in Business Settings.
  const points = [
    { Icon: CompassIcon, title: t.homeWhy1Title, text: t.homeWhy1Text },
    { Icon: MapPinned, title: t.homeWhy2Title, text: t.homeWhy2Text },
    { Icon: ShieldCheck, title: t.homeWhy3Title, text: t.homeWhy3Text },
    { Icon: CalendarCheck, title: t.homeWhy4Title, text: t.homeWhy4Text.replace('{hours}', pick(b, 'hours', locale)) },
  ];
  const stats: Row[] = settings.stats || [];
  return (
    <section className="border-y border-sand-200 bg-white py-20 md:py-24">
      <div className="container-x">
        <SectionHead center kicker={t.homeWhyKicker} title={pick(s, 'heading', locale)} subtitle={pick(s, 'subheading', locale)} />
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {points.map(({ Icon, title, text }) => (
            <div key={title} className="rounded-[var(--radius-card)] border border-sand-200 bg-paper p-6 transition-colors hover:border-forest-600">
              <span className="grid size-11 place-items-center rounded-xl bg-forest-50 text-forest-700"><Icon aria-hidden className="size-5" /></span>
              <h3 className="mt-5 text-lg font-bold text-forest-950">{title}</h3>
              <p className="mt-2 text-sm text-ink-500">{text}</p>
            </div>
          ))}
        </div>
        {stats.length ? (
          <dl className="mt-12 grid grid-cols-2 gap-6 border-t border-sand-200 pt-10 text-center md:grid-cols-3">
            {stats.map((st) => (
              <div key={st.value} className="flex flex-col-reverse gap-1">
                <dt className="text-xs font-bold uppercase tracking-wider text-ink-500">{pick(st, 'label', locale)}</dt>
                <dd className="font-display text-[2.25rem] font-bold leading-none text-forest-900 md:text-[3.25rem]">{digits(st.value, locale)}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        <div className="mt-10 text-center">
          <Link href={lp(locale, '/plan-trip')} className="inline-flex items-center gap-2 rounded-lg bg-ember-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-ember-700">
            {t.homePlanMyTrip}<ArrowRight aria-hidden className="size-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}

/** Tall photos (or reels, when there are any) across the whole page, always moving; a click opens the big photo. */
async function Reels({ s, locale, t }: P) {
  const n = Math.max(16, s.max_items || 0);
  const [reels, photos] = await Promise.all([listGallery('reel', n), listGallery('photo', n + 5)]);
  // The first five photos are already in "A day on the river".
  const items = reels.length ? reels : photos.length > 9 ? photos.slice(5) : photos;
  if (!items.length) return null;
  return (
    <section className="overflow-hidden bg-forest-950 py-16 text-white md:py-24" data-testid="home-gallery">
      <div className="container-x">
        <SectionHead {...head(s, locale)} tone="dark" center kicker={t.homeReelsKicker} />
      </div>
      <LightboxScope>
        <MovingRail tone="dark" label={pick(s, 'heading', locale)} labels={railLabels(t)} gapClass="gap-3 pr-3 md:gap-4 md:pr-4" itemClass="relative w-[15rem] shrink-0 sm:w-[18rem] xl:w-[20.5rem]"
          items={items.map((g) => {
            const v = parseVideo(g.video_url);
            const title = pick(g, 'title', locale);
            if (v) return <ReelTile key={g.id} video={v} poster={g.image} title={title} closeLabel={t.close} openLabel={t.openOn} />;
            const photo = <Img src={g.image} alt={title} sizes="(min-width:1280px) 330px, 290px" className="aspect-[9/16] rounded-2xl" imgClassName="transition-transform duration-700 group-hover:scale-105" />;
            return g.video_url ? (
              <a key={g.id} href={g.video_url} target="_blank" rel="noopener noreferrer" className="group block">{photo}<span className="absolute inset-x-3 bottom-3 text-sm font-medium">{title}</span></a>
            ) : (
              <button key={g.id} type="button" data-zoom={g.image} data-zoom-alt={title} aria-label={title || 'Photo'} className="group block w-full cursor-zoom-in">{photo}</button>
            );
          })} />
      </LightboxScope>
    </section>
  );
}

function FeaturedVideo({ s, locale, t, base }: P & { base: string }) {
  const v = parseVideo(s.media_url);
  if (!v) return null;
  const title = pick(s, 'heading', locale);
  return (
    <section id="featured-video" data-testid="featured-video" className="relative isolate overflow-hidden bg-forest-950 py-16 text-white md:py-24">
      <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(60%_80%_at_15%_0%,rgba(29,90,68,.55),transparent_70%),radial-gradient(50%_70%_at_100%_100%,rgba(196,30,36,.25),transparent_70%)]" />
      <div className="container-x">
        <div className="mb-8 flex flex-col gap-5 md:mb-10 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[.18em] text-ember-500">{t.watchVideo}</p>
            <h2 className="mt-2 font-display text-3xl font-bold leading-tight md:text-5xl">{title}</h2>
            {pick(s, 'subheading', locale) ? <p className="mt-3 text-lg text-white/70">{pick(s, 'subheading', locale)}</p> : null}
          </div>
          <ShareBar url={`${base}${lp(locale, '/')}#featured-video`} title={title} labels={{ share: t.share, shareOn: t.shareOn, copyLink: t.copyLink, linkCopied: t.linkCopied }} />
        </div>
        <VideoPlayer video={v} poster={s.image} title={title} playLabel={t.watchVideo} className={cn('rounded-3xl shadow-[0_30px_80px_-20px_rgba(0,0,0,.7)] ring-1 ring-white/10', v.vertical ? 'mx-auto aspect-[9/16] max-h-[80vh]' : 'aspect-video')} />
        {pick(s, 'button_label', locale) && s.button_url ? (
          <div className="mt-8 text-center"><Link href={/^https?:/.test(s.button_url) ? s.button_url : lp(locale, s.button_url)} className="inline-flex items-center gap-2 rounded-md bg-ember-600 px-6 py-3 font-semibold text-white hover:bg-ember-700">{pick(s, 'button_label', locale)}<ArrowRight aria-hidden className="size-4" /></Link></div>
        ) : null}
      </div>
    </section>
  );
}

async function OffersBlock({ s, locale, t }: P) {
  const today = dhakaToday();
  const offers = await listOffers(today, Math.max(1, s.max_items || 3) + 1);
  if (!offers.length) return null;
  const campaign = offers.find((o) => o.is_featured);
  const cards = offers.filter((o) => o !== campaign).slice(0, Math.max(1, s.max_items || 3));
  return (
    <section className="py-16 md:py-24" data-testid="home-offers">
      <div className="container-x">
        <SectionHead {...head(s, locale)} kicker={t.offers} />
        <div className="space-y-8">
          {campaign ? <OfferCampaign o={campaign} locale={locale} t={t} today={today} /> : null}
          {cards.length ? <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{cards.map((o) => <li key={o.id} className="flex"><OfferCard o={o} locale={locale} t={t} today={today} /></li>)}</ul> : null}
        </div>
        <div className="mt-8 text-center"><Link href={lp(locale, '/offers')} className="inline-flex items-center gap-2 font-semibold text-forest-800 hover:underline">{t.allOffers}<ArrowRight aria-hidden className="size-4" /></Link></div>
      </div>
    </section>
  );
}

async function MemoriesBlock({ s, locale, t }: P) {
  const items = (await listMemories(60)).filter((m) => !isTextReview(m)).slice(0, Math.max(8, s.max_items || 8));
  return (
    <section className="overflow-hidden bg-sand-100/60 py-16 md:py-24" data-testid="home-memories">
      <div className="container-x">
        <SectionHead {...head(s, locale)} kicker={t.homeMemoriesKicker} />
        {items.length ? (
          <LightboxScope>
            <MovingRail label={pick(s, 'heading', locale)} labels={railLabels(t)} gapClass="gap-5 pr-5 py-1" itemClass="w-[17rem] shrink-0 sm:w-[20rem]"
              items={items.map((m) => <MemoryCard key={m.id} m={m} locale={locale} t={t} compact />)} />
          </LightboxScope>
        ) : <p className="text-ink-500">{t.noMemories}</p>}
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href={lp(locale, '/memories#share')} className="inline-flex items-center gap-2 rounded-md bg-ember-600 px-5 py-3 font-semibold text-white hover:bg-ember-700">{t.shareMemory}</Link>
          {items.length ? <Link href={lp(locale, '/memories')} className="inline-flex items-center gap-2 rounded-md border border-forest-800 px-5 py-3 font-semibold text-forest-900 hover:bg-forest-50">{t.viewAll}<ArrowRight aria-hidden className="size-4" /></Link> : null}
        </div>
      </div>
    </section>
  );
}

async function Testimonials({ s, locale, t }: P) {
  const [own, guests] = await Promise.all([listTestimonials(), listMemories(200)]);
  const items = allReviews(own, guests, locale).slice(0, Math.max(3, s.max_items || 6));
  return (
    <section className="py-16 md:py-24" id="reviews" data-testid="home-reviews">
      <div className="container-x">
        <SectionHead center title={pick(s, 'heading', locale)} subtitle={pick(s, 'subheading', locale) || t.reviewSub} />
        {items.length ? (
          <ul className={cn('grid gap-5', items.length === 1 ? 'mx-auto max-w-2xl' : items.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-2 lg:grid-cols-3')}>
            {items.map((r) => <li key={r.id}><ReviewCard r={r} t={t} /></li>)}
          </ul>
        ) : <p className="text-center text-lg text-ink-500">{t.reviewFirst}</p>}
        <div className="mt-8 text-center"><ReviewButton l={reviewLabels(t)} /></div>
      </div>
    </section>
  );
}

async function Blog({ s, locale, t }: P) {
  const posts = await listPosts({ limit: s.max_items });
  if (!posts.length) return null;
  const [lead, ...rest] = posts;
  return (
    <section className="bg-sand-100 py-20 md:py-28">
      <div className="container-x">
        <SectionHead {...head(s, locale)} />
        <div className="grid gap-10 lg:grid-cols-2">
          <PostCard post={lead} locale={locale} t={t} large horizontal={!rest.length} />
          {rest.length ? <div className="grid gap-8 sm:grid-cols-2">{rest.map((p) => <PostCard key={p.id} post={p} locale={locale} t={t} />)}</div> : null}
        </div>
      </div>
    </section>
  );
}

async function Faq({ s, locale }: P) {
  const faqs = await listFaqs(s.max_items);
  if (!faqs.length) return null;
  const items = faqs.map((f) => ({ q: pick(f, 'question', locale), a: pick(f, 'answer', locale) }));
  return (
    <section className="py-20 md:py-28">
      <div className="container-x grid gap-10 lg:grid-cols-[0.7fr_1.3fr]">
        <div>
          <SectionHead {...head(s, locale)} className="md:flex-col md:items-start" />
        </div>
        <FaqList items={items} />
      </div>
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: items.map((i) => ({ '@type': 'Question', name: i.q, acceptedAnswer: { '@type': 'Answer', text: i.a } })) }} />
    </section>
  );
}

function Newsletter({ s, locale, t }: P) {
  return (
    <section className="bg-forest-800 text-white">
      <div className="container-x flex flex-col gap-6 py-14 md:flex-row md:items-center md:justify-between">
        <div className="max-w-xl">
          <h2 className="text-2xl font-bold md:text-3xl">{pick(s, 'heading', locale)}</h2>
          <p className="mt-2 text-forest-100/85">{pick(s, 'subheading', locale)}</p>
        </div>
        <NewsletterForm t={t} />
      </div>
    </section>
  );
}

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t, settings } = await ctx(params);
  const [sections, slides, dests, visas, props] = await Promise.all([getHomeSections(), getHeroSlides(), listDestinations({}), listVisas(), listProperties()]);
  const visible = sections.filter((s) => s.is_visible);
  const hero = visible.find((s) => s.section_key === 'hero');
  const heroCfg = heroConfig(settings.hero);
  const heroVid = heroCfg.mode === 'video' ? heroVideo(heroCfg.video) : null;
  const base = siteUrl(settings.seo);
  const b = settings.business || {};
  const open = openingHours(b.hours_en);

  const render = (s: S) => {
    const p: P = { s, locale, t };
    switch (s.section_key) {
      case 'destinations': return <Destinations key={s.id} {...p} />;
      case 'domestic_tours': return <ToursBlock key={s.id} {...p} category="domestic" />;
      case 'international_tours': return <ToursBlock key={s.id} {...p} category="international" />;
      case 'dream_tour': return <DreamTour key={s.id} {...p} />;
      case 'river': return <River key={s.id} {...p} />;
      case 'events': return <Events key={s.id} {...p} />;
      case 'houseboats': return <Properties key={s.id} {...p} type="houseboat" />;
      case 'resorts': return <Properties key={s.id} {...p} type="resort" />;
      case 'visa': return <Visa key={s.id} {...p} phone={b.phone_primary || ''} />;
      case 'why_us': return <WhyUs key={s.id} {...p} settings={settings} />;
      case 'reels': return <Reels key={s.id} {...p} />;
      case 'featured_video': return <FeaturedVideo key={s.id} {...p} base={base} />;
      case 'offers': return <OffersBlock key={s.id} {...p} />;
      case 'memories': return <MemoriesBlock key={s.id} {...p} />;
      case 'testimonials': return <Testimonials key={s.id} {...p} />;
      case 'blog': return <Blog key={s.id} {...p} />;
      case 'faq': return <Faq key={s.id} {...p} />;
      case 'newsletter': return <Newsletter key={s.id} {...p} />;
      default: return null;
    }
  };

  return (
    <>
      {hero ? (
        <HeroSlider
          slides={slides.map((sl) => ({ id: sl.id, title: pick(sl, 'title', locale), image: sl.image }))}
          heading={pick(hero, 'heading', locale)}
          sub={pick(hero, 'subheading', locale)}
          badge={pick(heroCfg as unknown as Row, 'badge', locale)}
          video={heroVid}
          poster={heroVid ? heroPoster(heroCfg, slides[0]?.image) : null}
          overlay={heroCfg.overlay}
          speed={heroCfg.speed}
          show={{ badge: heroCfg.show_badge, heading: heroCfg.show_heading, sub: heroCfg.show_sub, search: heroCfg.show_search, dots: heroCfg.show_dots }}
        >
          <SearchDock locale={locale} text={partText('search', locale, settings.ui_text?.[locale])} options={searchOptions(dests, visas, props, locale)} />
        </HeroSlider>
      ) : null}
      {/* Packages lead, as on the reference design; the rest follow the order set in the ERP. */}
      {[...visible.filter((s) => s.section_key === 'featured_video'), ...visible.filter((s) => s.section_key === 'domestic_tours'), ...visible.filter((s) => !['hero', 'domestic_tours', 'featured_video'].includes(s.section_key))].map(render)}
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'TravelAgency',
          name: pick(b, 'name', locale),
          alternateName: locale === 'bn' ? b.name_en : b.name_bn,
          url: `${base}${lp(locale, '/')}`,
          logo: `${base}/brand/logo-white.png`,
          image: absUrl(base, settings.seo?.og_image),
          telephone: `+88${b.phone_primary}`,
          email: b.email,
          foundingDate: String(b.established || ''),
          address: { '@type': 'PostalAddress', streetAddress: b.address_en, addressLocality: 'Dhaka', postalCode: '1000', addressCountry: 'BD' },
          ...(open ? { openingHoursSpecification: { '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], ...open } } : {}),
          sameAs: Object.values(settings.social || {}).filter(Boolean),
        }}
      />
    </>
  );
}
