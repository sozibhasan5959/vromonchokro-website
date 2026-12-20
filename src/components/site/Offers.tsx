import Link from 'next/link';
import { ArrowRight, BadgePercent, CalendarClock, Sparkles } from 'lucide-react';
import { Img } from './Img';
import { CopyCode } from './CopyCode';
import { formatDate, lp, pick, type Locale } from '@/lib/i18n';
import type { Dict } from '@/lib/dictionary';
import type { Row } from '@/lib/repos/content';
import { cn } from '@/lib/cn';

const day = (v: unknown) => (v ? String(v instanceof Date ? v.toISOString() : v).slice(0, 10) : '');

export function offerHref(o: Row, locale: Locale) {
  if (o.link_url) return /^https?:/.test(o.link_url) ? o.link_url : lp(locale, o.link_url + (o.promo_code && !o.link_url.includes('?') ? `?promo=${o.promo_code}` : ''));
  return lp(locale, `/book${o.promo_code ? `?promo=${encodeURIComponent(o.promo_code)}` : ''}`);
}

function Validity({ o, locale, t, today, className }: { o: Row; locale: Locale; t: Dict; today: string; className?: string }) {
  const until = day(o.valid_until);
  if (!until) return null;
  return (
    <p className={cn('inline-flex items-center gap-1.5 text-xs font-semibold', className)}>
      <CalendarClock aria-hidden className="size-3.5" />
      {until === today ? t.endsToday : t.validUntil.replace('{date}', formatDate(until, locale))}
    </p>
  );
}

/** Large campaign banner (an offer marked "Campaign banner"). */
export function OfferCampaign({ o, locale, t, today }: { o: Row; locale: Locale; t: Dict; today: string }) {
  const href = offerHref(o, locale);
  return (
    <article data-testid="offer-campaign" className="relative isolate overflow-hidden rounded-3xl bg-forest-950 text-white shadow-xl">
      {o.image ? <Img src={o.image} alt="" sizes="(min-width:1024px) 1200px, 100vw" className="absolute inset-0 -z-20 bg-forest-950" imgClassName="opacity-45" /> : null}
      <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(90%_120%_at_0%_100%,rgba(196,30,36,.55),transparent_60%),linear-gradient(90deg,rgba(18,21,48,.95),rgba(18,21,48,.55))]" />
      <div className="grid gap-6 p-7 sm:p-10 md:grid-cols-[1.6fr_1fr] md:items-end md:p-14">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-[.14em] text-sand-100 ring-1 ring-white/20"><Sparkles aria-hidden className="size-3.5 text-ember-500" />{t.campaign}</p>
          <h2 className="mt-4 font-display text-3xl font-bold leading-tight sm:text-4xl md:text-5xl">{pick(o, 'title', locale)}</h2>
          {pick(o, 'subtitle', locale) ? <p className="mt-3 max-w-2xl text-lg text-white/80">{pick(o, 'subtitle', locale)}</p> : null}
          {pick(o, 'details', locale) ? <p className="mt-3 max-w-2xl whitespace-pre-line text-sm text-white/65">{pick(o, 'details', locale)}</p> : null}
        </div>
        <div className="flex flex-col items-start gap-4 md:items-end">
          {pick(o, 'badge', locale) ? <span className="rounded-2xl bg-ember-600 px-5 py-3 font-display text-3xl font-bold shadow-lg md:text-4xl">{pick(o, 'badge', locale)}</span> : null}
          {o.promo_code ? <CopyCode code={o.promo_code} copyLabel={t.copy} copiedLabel={t.copied} tone="dark" /> : null}
          <Validity o={o} locale={locale} t={t} today={today} className="text-sand-100" />
          <Link href={href} className="inline-flex items-center gap-2 rounded-md bg-white px-5 py-3 font-semibold text-forest-950 transition hover:bg-sand-100">
            {o.promo_code && !o.link_url ? t.bookWithCode : t.viewOffer}<ArrowRight aria-hidden className="size-4" />
          </Link>
        </div>
      </div>
    </article>
  );
}

export function OfferCard({ o, locale, t, today }: { o: Row; locale: Locale; t: Dict; today: string }) {
  const href = offerHref(o, locale);
  return (
    <article data-testid="offer-card" className="group relative flex w-full flex-col overflow-hidden rounded-2xl border border-sand-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg">
      <div className="relative">
        <Img src={o.image} alt={pick(o, 'title', locale)} sizes="(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw" className="aspect-[16/9]" imgClassName="transition-transform duration-700 group-hover:scale-105" />
        {pick(o, 'badge', locale) ? <span className="absolute left-3 top-3 rounded-lg bg-ember-600 px-3 py-1.5 text-sm font-bold text-white shadow">{pick(o, 'badge', locale)}</span> : null}
      </div>
      {/* Ticket notch */}
      <div aria-hidden className="relative h-0 border-t border-dashed border-sand-300">
        <span className="absolute -left-3 -top-3 size-6 rounded-full bg-sand-50 ring-1 ring-sand-200" />
        <span className="absolute -right-3 -top-3 size-6 rounded-full bg-sand-50 ring-1 ring-sand-200" />
      </div>
      <div className="flex flex-1 flex-col gap-3 p-5">
        <h3 className="font-display text-xl font-bold leading-snug text-forest-950">{pick(o, 'title', locale)}</h3>
        {pick(o, 'subtitle', locale) ? <p className="text-sm text-ink-700">{pick(o, 'subtitle', locale)}</p> : null}
        {pick(o, 'details', locale) ? <p className="line-clamp-3 whitespace-pre-line text-sm text-ink-500">{pick(o, 'details', locale)}</p> : null}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-2">
          {o.promo_code ? <CopyCode code={o.promo_code} copyLabel={t.copy} copiedLabel={t.copied} /> : <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-forest-800"><BadgePercent aria-hidden className="size-4" />{t.offers}</span>}
          <Validity o={o} locale={locale} t={t} today={today} className="text-ink-500" />
        </div>
        <Link href={href} className="inline-flex items-center justify-center gap-2 rounded-md bg-forest-800 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forest-900">
          {o.promo_code && !o.link_url ? t.bookWithCode : t.viewOffer}<ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>
    </article>
  );
}
