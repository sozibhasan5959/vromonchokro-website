import Link from 'next/link';
import { CalendarDays, Clock, MapPin, ArrowRight, BedDouble, Users } from 'lucide-react';
import { Img } from './Img';
import { cn } from '@/lib/cn';
import { digits, formatDate, formatMoney, lp, pick, type Locale } from '@/lib/i18n';
import type { Dict } from '@/lib/dictionary';
import type { Row } from '@/lib/repos/content';

export function Price({ amount, currency, locale, t, note, className }: { amount: unknown; currency: string; locale: Locale; t: Dict; note?: string; className?: string }) {
  const value = formatMoney(amount as number, currency, locale);
  if (!value) return null;
  return (
    <p className={cn('leading-tight', className)}>
      <span className="text-sm text-ink-500">{t.from} </span>
      <span className="font-display text-xl font-bold text-ember-600">{value}</span>
      {note ? <span className="block text-xs text-ink-500">{note}</span> : null}
    </p>
  );
}

const catLabel = (c: string, t: Dict) => (c === 'international' ? t.international : c === 'offbeat' ? t.offbeat : t.domestic);

/** Standard package card (grids, rails, listings). */
export function TourCard({ tour, locale, t, priority }: { tour: Row; locale: Locale; t: Dict; priority?: boolean }) {
  const title = pick(tour, 'title', locale);
  const href = lp(locale, `/tours/${tour.slug}`);
  const bn = locale === 'bn';
  const price = formatMoney(tour.price_from, tour.currency, locale);
  const place = pick(tour, 'dest', locale) || pick(tour, 'location', locale);
  const duration = pick(tour, 'duration', locale);
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-sand-200 bg-white shadow-[0_1px_2px_rgb(15_23_42/0.04)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[var(--shadow-lift)]">
      <div className="relative">
        <Img src={tour.cover_image} alt={title} sizes="(min-width:1024px) 30vw, (min-width:640px) 45vw, 90vw" priority={priority} className="aspect-[4/3]" imgClassName="transition-transform duration-700 ease-[var(--ease-out-soft)] group-hover:scale-[1.05]" />
        <div className="absolute inset-x-0 top-0 flex items-start justify-between p-3">
          {Number(tour.is_featured) ? <span className="rounded-full bg-ember-600 px-2.5 py-1 text-[0.7rem] font-bold uppercase tracking-wide text-white shadow">★ {bn ? 'সেরা পছন্দ' : 'Top choice'}</span> : <span />}
          <span className="rounded-full bg-white/95 px-2.5 py-1 text-[0.7rem] font-semibold text-forest-800">{catLabel(tour.category, t)}</span>
        </div>
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3">
          {place ? <span className="truncate rounded-full bg-forest-950/75 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur">{place}</span> : <span />}
          {duration ? <span className="flex shrink-0 items-center gap-1 rounded-full bg-forest-950/75 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur"><Clock aria-hidden className="size-3.5 text-forest-200" />{duration}</span> : null}
        </div>
      </div>
      <div className="flex flex-1 flex-col p-5">
        <p className="flex items-center gap-1.5 text-sm text-ink-500"><MapPin aria-hidden className="size-3.5 text-forest-700" />{pick(tour, 'location', locale) || place}</p>
        <h3 className="mt-1.5 line-clamp-2 text-lg font-bold leading-snug text-forest-950">
          <Link href={href} className="after:absolute after:inset-0">{title}</Link>
        </h3>
        {pick(tour, 'summary', locale) ? <p className="mt-2 line-clamp-2 text-sm text-ink-500">{pick(tour, 'summary', locale)}</p> : null}
        <div className="mt-auto pt-4"><div className="flex flex-wrap items-end justify-between gap-3 border-t border-sand-200 pt-4">
          <div className="min-w-0">
            <p className="text-[0.65rem] font-bold uppercase tracking-wider text-ink-500">{bn ? 'শুরু' : 'Starting from'}</p>
            {price ? <p className="font-display text-xl font-bold leading-tight text-ember-600">{price}</p> : <p className="font-semibold text-ink-700">{bn ? 'দাম জানতে কল করুন' : 'Call for price'}</p>}
            {pick(tour, 'price_note', locale) ? <p className="truncate text-[0.7rem] text-ink-500">{pick(tour, 'price_note', locale)}</p> : null}
          </div>
          <div className="relative z-10 flex shrink-0 gap-2">
            <Link href={href} className="hidden rounded-lg border border-sand-200 px-3 py-2 text-sm font-semibold text-ink-900 transition-colors hover:border-forest-600 hover:text-forest-700 sm:inline-flex">{t.details} <ArrowRight aria-hidden className="ml-1 size-4" /></Link>
            <Link href={`${href}#enquire`} className="rounded-lg bg-forest-800 px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-forest-900">{bn ? 'বুক করুন' : 'Book now'}</Link>
          </div>
        </div></div>
      </div>
    </article>
  );
}

/** Large editorial card: image dominant, copy over a gradient. Used for the lead item in a section. */
export function FeatureCard({ href, image, title, kicker, meta, price, locale, t, currency, className }: {
  href: string; image?: string | null; title: string; kicker?: string; meta?: string; price?: unknown; currency?: string; locale: Locale; t: Dict; className?: string;
}) {
  return (
    <article className={cn('group relative isolate flex min-h-[26rem] flex-col justify-end overflow-hidden rounded-[var(--radius-card)] text-white', className)}>
      <Img src={image} alt={title} sizes="(min-width:1024px) 55vw, 100vw" className="absolute inset-0 -z-10" imgClassName="transition-transform duration-[1.2s] ease-[var(--ease-out-soft)] group-hover:scale-[1.03]" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-forest-950/90 via-forest-950/35 to-transparent" />
      <div className="p-6 md:p-8">
        {kicker ? <p className="text-sm font-medium text-forest-100">{kicker}</p> : null}
        <h3 className="mt-1 max-w-xl text-2xl font-bold md:text-[2rem]">
          <Link href={href} className="after:absolute after:inset-0">{title}</Link>
        </h3>
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2">
          {meta ? <span className="flex items-center gap-1.5 text-forest-100"><Clock aria-hidden className="size-4" />{meta}</span> : null}
          {price !== undefined && price !== null ? (
            <span><span className="text-sm text-forest-100">{t.from} </span><span className="font-display text-2xl font-bold">{formatMoney(price as number, currency || 'BDT', locale)}</span></span>
          ) : null}
        </div>
      </div>
    </article>
  );
}

export function PropertyCard({ p, locale, t, wide }: { p: Row; locale: Locale; t: Dict; wide?: boolean }) {
  const name = pick(p, 'name', locale);
  const base = p.type === 'houseboat' ? '/houseboats' : '/resorts';
  return (
    <article className="group relative flex h-full flex-col">
      <Img src={p.cover_image} alt={name} sizes={wide ? '(min-width:640px) 50vw, 90vw' : '(min-width:1024px) 25vw, (min-width:640px) 45vw, 80vw'} className={cn('rounded-[var(--radius-card)]', wide ? 'aspect-[16/10]' : 'aspect-[4/5]')} imgClassName="transition-transform duration-700 group-hover:scale-[1.04]" />
      <div className="pt-4">
        <p className="flex items-center gap-1.5 text-sm text-ink-500"><MapPin aria-hidden className="size-3.5" />{pick(p, 'location', locale)}</p>
        <h3 className="mt-1 text-lg font-bold text-forest-950">
          <Link href={lp(locale, `${base}/${p.slug}`)} className="after:absolute after:inset-0">{name}</Link>
        </h3>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-700">
          {p.rooms ? <span className="flex items-center gap-1"><BedDouble aria-hidden className="size-4" />{digits(p.rooms, locale)} {t.rooms}</span> : null}
          {p.max_guests ? <span className="flex items-center gap-1"><Users aria-hidden className="size-4" />{digits(p.max_guests, locale)}</span> : null}
        </div>
        <Price amount={p.price_from} currency={p.currency} locale={locale} t={t} note={pick(p, 'price_note', locale)} className="mt-2" />
      </div>
    </article>
  );
}

export function EventCard({ ev, locale, t }: { ev: Row; locale: Locale; t: Dict }) {
  const title = pick(ev, 'title', locale);
  const [y, m, d] = String(ev.start_at).slice(0, 10).split('-');
  const month = formatDate(`${y}-${m}-01`, locale).split(' ')[1];
  const past = Number(ev.is_past) === 1;
  return (
    <article className={cn('group relative flex gap-4 rounded-[var(--radius-card)] border border-sand-200 bg-white p-3 pr-5 transition-colors hover:border-forest-600', past && 'opacity-80')}>
      <Img src={ev.cover_image} alt="" sizes="128px" className="size-28 shrink-0 rounded-md sm:size-32" />
      <div className="flex min-w-0 flex-1 flex-col py-1">
        <div className="flex items-center gap-2 text-sm">
          <span className="font-display font-bold text-forest-800">{digits(Number(d), locale)} {month}</span>
          <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', past ? 'bg-ink-100 text-ink-500' : 'bg-ember-50 text-ember-700')}>{past ? t.past : t.upcoming}</span>
        </div>
        <h3 className="mt-1 line-clamp-2 font-bold leading-snug text-forest-950">
          <Link href={lp(locale, `/events/${ev.slug}`)} className="after:absolute after:inset-0">{title}</Link>
        </h3>
        <p className="mt-auto flex flex-wrap items-center gap-x-3 pt-2 text-sm text-ink-500">
          <span className="flex items-center gap-1"><MapPin aria-hidden className="size-3.5" />{pick(ev, 'location', locale)}</span>
          {formatMoney(ev.price_from, ev.currency, locale) ? <span className="font-semibold text-ink-900">{t.from} {formatMoney(ev.price_from, ev.currency, locale)}</span> : null}
        </p>
      </div>
    </article>
  );
}

export function DestinationTile({ d, locale, className, sizes = '(min-width:1024px) 22vw, 60vw' }: { d: Row; locale: Locale; t?: Dict; className?: string; sizes?: string }) {
  const name = pick(d, 'name', locale);
  return (
    <article className={cn('group relative isolate overflow-hidden rounded-[var(--radius-card)] text-white', className)}>
      <Img src={d.cover_image} alt={name} sizes={sizes} className="absolute inset-0 -z-10" imgClassName="transition-transform duration-700 group-hover:scale-[1.05]" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-forest-950/85 via-forest-950/10 to-transparent" />
      <div className="flex h-full flex-col justify-end p-5">
        <h3 className="text-xl font-bold md:text-2xl">
          <Link href={lp(locale, `/destinations/${d.slug}`)} className="after:absolute after:inset-0">{name}</Link>
        </h3>
        {Number(d.tour_count) > 0 ? <p className="text-sm text-forest-100">{digits(d.tour_count, locale)} {locale === 'bn' ? 'টি ট্যুর' : Number(d.tour_count) === 1 ? 'tour' : 'tours'}</p> : null}
        {pick(d, 'summary', locale) ? <p className="mt-1 line-clamp-2 text-sm text-white/80 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">{pick(d, 'summary', locale)}</p> : null}
      </div>
    </article>
  );
}

export function VisaRow({ v, locale, t }: { v: Row; locale: Locale; t: Dict }) {
  return (
    <li className="group relative">
      <div className="flex items-center gap-4 border-b border-sand-200 py-4 transition-colors group-hover:border-forest-600">
        <Img src={v.cover_image} alt="" sizes="56px" className="size-14 shrink-0 rounded-full" />
        <div className="min-w-0 flex-1">
          <h3 className="font-bold text-forest-950">
            <Link href={lp(locale, `/visa/${v.slug}`)} className="after:absolute after:inset-0">{pick(v, 'title', locale)}</Link>
          </h3>
          <p className="flex items-center gap-1.5 text-sm text-ink-500"><Clock aria-hidden className="size-3.5" />{pick(v, 'processing_time', locale)}</p>
        </div>
        <p className="text-right">
          <span className="block text-xs text-ink-500">{t.visaFee}</span>
          <span className="font-display text-lg font-bold text-forest-900">{formatMoney(v.fee, v.currency, locale)}</span>
        </p>
        <ArrowRight aria-hidden className="size-5 shrink-0 text-ink-300 transition-transform group-hover:translate-x-1 group-hover:text-forest-700" />
      </div>
    </li>
  );
}

export function PostCard({ post, locale, large, horizontal }: { post: Row; locale: Locale; t?: Dict; large?: boolean; horizontal?: boolean }) {
  const title = pick(post, 'title', locale);
  return (
    <article className={cn('group relative', horizontal && 'grid items-center gap-8 lg:col-span-2 lg:grid-cols-2')}>
      <Img src={post.cover_image} alt={title} sizes={large ? '(min-width:1024px) 50vw, 100vw' : '(min-width:1024px) 25vw, 90vw'} className={cn('rounded-[var(--radius-card)]', large ? 'aspect-[16/10]' : 'aspect-[3/2]')} imgClassName="transition-transform duration-700 group-hover:scale-[1.03]" />
      <div>
      <p className={cn('flex items-center gap-2 text-sm text-ink-500', !horizontal && 'mt-4')}>
        {pick(post, 'cat', locale) ? <span className="font-medium text-forest-700">{pick(post, 'cat', locale)}</span> : null}
        <span className="flex items-center gap-1"><CalendarDays aria-hidden className="size-3.5" />{formatDate(post.date, locale)}</span>
      </p>
      <h3 className={cn('mt-1 font-bold text-forest-950', large ? 'text-2xl' : 'text-lg')}>
        <Link href={lp(locale, `/blog/${post.slug}`)} className="after:absolute after:inset-0">{title}</Link>
      </h3>
      {large && pick(post, 'excerpt', locale) ? <p className="mt-2 line-clamp-3 text-ink-500">{pick(post, 'excerpt', locale)}</p> : null}
      </div>
    </article>
  );
}
