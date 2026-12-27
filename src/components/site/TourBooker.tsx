'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CalendarCheck2, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Images, Loader2, Lock, Minus, Mountain, Plus, ShieldCheck, TicketPercent, Users, X } from 'lucide-react';
import { Field, inputCls } from './fields';
import { Honeypot, useFormSubmit } from './useFormSubmit';
import { CImage } from './CImage';
import { LightboxDialog } from './Lightbox';
import { cn } from '@/lib/cn';
import { digits, formatMoney, type Locale } from '@/lib/i18n';
import { dhakaToday } from '@/lib/dates';
import { readTrip } from '@/lib/trip-prefill';
import type { Dict } from '@/lib/dictionary';

/** One bookable package. `item` is what the booking API resolves again on the server, price included. */
export type TourPick = { item: string; name: string; price: number | null; images: string[]; note: string; includes: string[] };

const addDays = (day: string, n: number) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const addMonths = (ym: string, n: number) => { const d = new Date(`${ym}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };
const gap = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

/**
 * Booking on a tour page, laid out like the room booking of houseboats and resorts: a date + travellers bar with a
 * calendar, the packages as cards, and a sticky "Your booking" card with the price and the form. Payment is the next page.
 */
export function TourBooker({ picks, currency, priceNote, away, locale, t, payNext, enquiry }: {
  picks: TourPick[]; currency: string; priceNote: string; /** Days until the guest is back; null = they pick the return date. */ away: number | null; locale: Locale; t: Dict; payNext: boolean; /** The "just asking" form, under the booking form. */ enquiry?: ReactNode;
}) {
  const en = locale === 'en';
  const router = useRouter();
  const today = dhakaToday();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [start, setStart] = useState<string | null>(null);
  const [end, setEnd] = useState<string | null>(null);
  const [calOpen, setCalOpen] = useState(false);
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [guestsOpen, setGuestsOpen] = useState(false);
  const [item, setItem] = useState(picks.length === 1 ? picks[0].item : '');
  const [need, setNeed] = useState(false);
  const [showNote, setShowNote] = useState(false);
  const [box, setBox] = useState<{ pick: number; i: number } | null>(null);
  const guestsRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const { state, submit } = useFormSubmit('/api/public/booking');
  // Promo code: `want` is what the guest asked for; the server says whether it applies, and checks again when booking.
  const [showPromo, setShowPromo] = useState(false);
  const [promoText, setPromoText] = useState('');
  const [want, setWant] = useState('');
  const [promo, setPromo] = useState<{ code: string; discount: number } | null>(null);
  const [promoErr, setPromoErr] = useState('');
  const [promoBusy, setPromoBusy] = useState(false);

  const setTrip = useCallback((d: string) => { setStart(d); setEnd(away === null ? null : addDays(d, away)); }, [away]);

  // Date and travellers from the search box or the link; an offer link may carry a promo code.
  useEffect(() => {
    const trip = readTrip();
    if (trip.date) { setTrip(trip.date); setMonth(trip.date.slice(0, 7)); }
    if (trip.adults) setAdults(trip.adults);
    if (trip.children) setChildren(trip.children);
    const code = (new URLSearchParams(window.location.search).get('promo') || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 40);
    if (code) { setShowPromo(true); setPromoText(code); setWant(code); }
  }, [setTrip]);

  useEffect(() => {
    if (!guestsOpen) return;
    const out = (e: MouseEvent) => { if (!guestsRef.current?.contains(e.target as Node)) setGuestsOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setGuestsOpen(false); };
    document.addEventListener('mousedown', out); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', out); document.removeEventListener('keydown', esc); };
  }, [guestsOpen]);

  const many = picks.length > 1;
  const pick = picks.find((p) => p.item === item) || null;
  const n = (x: number) => digits(x, locale);
  const money = (x: number) => formatMoney(x, currency, locale);
  const gross = pick?.price ? pick.price * adults : 0;
  const total = Math.max(0, gross - (promo?.discount || 0));
  const fmtDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString(en ? 'en-GB' : 'bn-BD', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const fmtMonth = (ym: string) => new Date(`${ym}-01T00:00:00Z`).toLocaleDateString(en ? 'en-GB' : 'bn-BD', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const weekdays = useMemo(() => Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2026, 0, 3 + i)).toLocaleDateString(en ? 'en-GB' : 'bn-BD', { weekday: 'narrow', timeZone: 'UTC' })), [en]);
  const nights = start && end ? gap(start, end) : null;
  const length = nights === null ? (away === null ? '' : away === 0 ? t.dayTripStay : t.stayNights.replace('{n}', n(away))) : nights === 0 ? t.dayTripStay : t.stayNights.replace('{n}', n(nights));
  const guestText = `${n(adults)} ${t.adults}${children ? ` · ${n(children)} ${t.children}` : ''}`;
  const word = (code: string) => (t as Record<string, string>)[code] || t.required;
  const fe = (k: string) => (state.fields?.[k] ? word(state.fields[k]) : undefined);

  useEffect(() => {
    if (!want) { setPromo(null); setPromoErr(''); return; }
    const ctrl = new AbortController();
    setPromoBusy(true);
    fetch('/api/public/promo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctrl.signal, body: JSON.stringify({ code: want, item: item || undefined, adults, locale }) })
      .then((r) => r.json())
      .then((d) => {
        if (d?.ok) { setPromo({ code: d.code, discount: Number(d.discount) || 0 }); setPromoErr(''); }
        else { setPromo(null); setPromoErr(d?.error === 'promoMinAmount' && d.min ? t.promoMinAmount.replace('{amount}', formatMoney(d.min, currency, locale)) : (t as Record<string, string>)[d?.error] || t.promoInvalid); }
      })
      .catch((e) => { if (e?.name !== 'AbortError') { setPromo(null); setPromoErr(t.serverError); } })
      .finally(() => setPromoBusy(false));
    return () => ctrl.abort();
  }, [want, item, adults, locale, t, currency]);

  function pickDay(d: string) {
    if (d < today) return;
    if (away !== null) { setTrip(d); setCalOpen(false); return; }
    if (!start || end || d < start) { setStart(d); setEnd(null); return; }
    setEnd(d); setCalOpen(false);
  }
  const openCalendar = () => { setCalOpen(true); if (start) setMonth(start.slice(0, 7)); };

  const stepper = (label: string, value: number, set: (v: number) => void, min: number, max: number) => (
    <div className="flex items-center justify-between gap-4 py-2">
      <span className="text-sm font-semibold text-forest-950">{label}</span>
      <div className="inline-flex items-center gap-1">
        <button type="button" onClick={() => set(Math.max(min, value - 1))} disabled={value <= min} aria-label={`− ${label}`} className="grid size-9 place-items-center rounded-full ring-1 ring-sand-300 hover:bg-sand-100 disabled:opacity-30"><Minus className="size-4" /></button>
        <span className="w-8 text-center font-bold">{n(value)}</span>
        <button type="button" onClick={() => set(Math.min(max, value + 1))} disabled={value >= max} aria-label={`+ ${label}`} className="grid size-9 place-items-center rounded-full ring-1 ring-sand-300 hover:bg-sand-100 disabled:opacity-30"><Plus className="size-4" /></button>
      </div>
    </div>
  );
  const barLabel = `block text-[11px] font-semibold text-ink-500 ${en ? 'uppercase tracking-wide' : ''}`;

  return (
    <section id="availability" className="scroll-mt-28" data-testid="tour-booker">
      {/* Older links and the tour cards jump to #enquire. */}
      <span id="enquire" className="block scroll-mt-28" />
      <div className="rounded-3xl bg-gradient-to-br from-forest-900 via-forest-800 to-forest-700 p-4 text-white shadow-[0_18px_50px_-24px_rgba(18,21,48,.7)] sm:p-6">
        <h2 className="flex items-center gap-2 text-xl font-bold sm:text-2xl"><CalendarCheck2 aria-hidden className="size-6 text-ember-300" />{many ? t.tpTitleMany : t.tpTitle}</h2>
        <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-white p-2 text-ink-900 sm:grid-cols-[1fr_1fr_1.2fr_auto]">
          <button type="button" onClick={openCalendar} className="rounded-xl px-3 py-2.5 text-left hover:bg-sand-50 sm:px-4" aria-expanded={calOpen} aria-controls="tour-calendar" data-testid="tour-start">
            <span className={barLabel}>{t.tpStart}</span>
            <b className="flex items-center gap-1.5 text-sm text-forest-950 sm:text-base"><CalendarDays aria-hidden className="size-4 shrink-0 text-forest-700" />{start ? fmtDay(start) : t.tpSetDate}</b>
          </button>
          <button type="button" onClick={openCalendar} className="rounded-xl px-3 py-2.5 text-left hover:bg-sand-50 sm:border-l sm:border-sand-200 sm:px-4" data-testid="tour-end">
            <span className={barLabel}>{t.tpReturn}</span>
            <b className="flex items-center gap-1.5 text-sm text-forest-950 sm:text-base"><CalendarDays aria-hidden className="size-4 shrink-0 text-forest-700" />{end ? fmtDay(end) : '…'}</b>
          </button>
          <div ref={guestsRef} className="relative col-span-2 border-t border-sand-200 sm:col-span-1 sm:border-l sm:border-t-0">
            <button type="button" onClick={() => setGuestsOpen((o) => !o)} aria-expanded={guestsOpen} className="w-full rounded-xl px-3 py-2.5 text-left hover:bg-sand-50 sm:px-4" data-testid="tour-guests">
              <span className={barLabel}>{t.tpTravellers}</span>
              <b className="flex items-center gap-1.5 text-sm text-forest-950 sm:text-base"><Users aria-hidden className="size-4 shrink-0 text-forest-700" />{guestText}<ChevronDown aria-hidden className={cn('ml-auto size-4 transition', guestsOpen && 'rotate-180')} /></b>
            </button>
            {guestsOpen ? (
              <div className="absolute left-0 right-0 top-full z-30 mt-2 rounded-2xl bg-white p-4 shadow-2xl ring-1 ring-black/5 sm:left-auto sm:w-72">
                {stepper(t.adults, adults, setAdults, 1, 500)}
                {stepper(t.children, children, setChildren, 0, 200)}
                <button type="button" onClick={() => setGuestsOpen(false)} className="mt-2 w-full rounded-full bg-forest-800 py-2 text-sm font-bold text-white">{t.stayDone}</button>
              </div>
            ) : null}
          </div>
          {length ? <div className="col-span-2 flex items-center justify-center rounded-xl bg-forest-50 px-4 py-2.5 text-center sm:col-span-1"><span className="text-sm font-bold text-forest-900">{length}</span></div> : null}
        </div>
      </div>

      <div id="tour-calendar" hidden={!calOpen} className="mt-3 scroll-mt-28 rounded-3xl border border-sand-200 bg-white p-3 shadow-sm sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <button type="button" aria-label={t.stayPrevMonth} className="grid size-9 place-items-center rounded-full bg-sand-50 ring-1 ring-sand-200 hover:bg-sand-100 disabled:opacity-30" disabled={month <= today.slice(0, 7)} onClick={() => setMonth(addMonths(month, -1))}><ChevronLeft className="size-5" /></button>
          <p className="text-center text-sm font-semibold text-forest-900" aria-live="polite">{away === null && start && !end ? t.tpPickReturn : t.tpPickStart}</p>
          <button type="button" aria-label={t.stayNextMonth} className="grid size-9 place-items-center rounded-full bg-sand-50 ring-1 ring-sand-200 hover:bg-sand-100" onClick={() => setMonth(addMonths(month, 1))}><ChevronRight className="size-5" /></button>
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          {[month, addMonths(month, 1)].map((m, mi) => {
            const lead = (new Date(`${m}-01T00:00:00Z`).getUTCDay() + 1) % 7; // week starts on Saturday
            const len = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate();
            return (
              <div key={m} className={cn(mi === 1 && 'hidden md:block')}>
                <p className="mb-2 text-center font-bold text-forest-950">{fmtMonth(m)}</p>
                <div className="grid grid-cols-7 gap-1 text-center text-xs text-ink-500">{weekdays.map((w, i) => <span key={i} className={cn(i < 1 || i === 6 ? 'text-ember-700' : '')}>{w}</span>)}</div>
                <div className="mt-1 grid grid-cols-7 gap-1">
                  {Array.from({ length: lead }, (_, i) => <span key={`l${i}`} />)}
                  {Array.from({ length: len }, (_, i) => {
                    const d = `${m}-${String(i + 1).padStart(2, '0')}`;
                    const past = d < today, edge = d === start || d === end, inside = !!start && !!end && d > start && d < end;
                    return (
                      <button key={d} type="button" disabled={past} onClick={() => pickDay(d)} data-day={d} aria-label={fmtDay(d)} aria-pressed={edge}
                        className={cn('aspect-square max-h-12 w-full rounded-lg text-sm font-semibold transition', past ? 'cursor-default text-ink-300' : 'bg-white text-forest-900 ring-1 ring-forest-100 hover:ring-forest-400',
                          inside && 'bg-forest-100 ring-forest-200', edge && 'bg-forest-800 text-white ring-forest-800 hover:bg-forest-800')}>{n(i + 1)}</button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_23rem]">
        <div ref={listRef} className="min-w-0 scroll-mt-40">
          <h3 className="text-xl font-bold text-forest-950">{many ? t.tpPackages : t.tpOnePackage}</h3>
          {many ? <p className={cn('text-sm', need && !pick ? 'font-semibold text-ember-700' : 'text-ink-600')} role={need && !pick ? 'alert' : undefined}>{need && !pick ? t.tpPickFirst : t.tpPackagesHint}</p> : null}
          <ul className="mt-4 space-y-4">
            {picks.map((p, pi) => {
              const on = p.item === item;
              return (
                <li key={p.item} data-testid="tour-package" className={cn('group/pack overflow-hidden rounded-2xl border bg-white transition hover:shadow-[0_14px_40px_-22px_rgba(18,21,48,.45)]', on && many ? 'border-forest-600 shadow-[0_0_0_3px_rgba(39,44,87,.12)]' : 'border-sand-200')}>
                  <div className="flex flex-col sm:flex-row">
                    <button type="button" disabled={!p.images.length} onClick={() => setBox({ pick: pi, i: 0 })} aria-label={`${t.viewPhotos}: ${p.name}`} className="relative aspect-[16/10] shrink-0 overflow-hidden bg-sand-100 sm:aspect-auto sm:min-h-52 sm:w-64 md:w-72">
                      {p.images[0] ? <CImage src={p.images[0]} alt={p.name} fill sizes="(min-width:640px) 290px, 100vw" className="object-cover transition duration-500 group-hover/pack:scale-105" />
                        : <span className="absolute inset-0 grid place-items-center text-forest-300"><Mountain className="size-10" /></span>}
                      {p.images.length ? <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur"><Images aria-hidden className="size-3.5" />{n(p.images.length)}</span> : null}
                    </button>
                    <div className="flex min-w-0 flex-1 flex-col gap-2.5 p-4 sm:p-5">
                      <div className="flex items-start justify-between gap-3">
                        <h4 className="min-w-0 text-lg font-bold leading-snug text-forest-950">{p.name}</h4>
                        {p.price ? <p className="shrink-0 text-right"><b className="whitespace-nowrap text-xl text-ember-700">{money(p.price)}</b><span className="block max-w-36 text-[11px] text-ink-500">{priceNote || t.perPerson}</span></p>
                          : <p className="shrink-0 text-sm font-semibold text-ink-700">{t.tpNoPrice}</p>}
                      </div>
                      {p.note ? <p className="whitespace-pre-line text-sm leading-relaxed text-ink-700">{p.note}</p> : null}
                      {p.includes.length ? (
                        <ul className="grid gap-x-4 gap-y-1.5 text-sm text-ink-700 sm:grid-cols-2">
                          {p.includes.map((x) => <li key={x} className="flex gap-2"><Check aria-hidden className="mt-0.5 size-4 shrink-0 text-forest-700" />{x}</li>)}
                        </ul>
                      ) : null}
                      {many ? (
                        <div className="mt-auto flex justify-end pt-1">
                          <button type="button" aria-pressed={on} onClick={() => { setItem(p.item); setNeed(false); }} aria-label={`${t.tpChoose}: ${p.name}`}
                            className={cn('inline-flex items-center gap-1.5 rounded-full border-2 border-forest-700 px-4 py-1.5 text-sm font-bold', on ? 'bg-forest-800 text-white' : 'text-forest-800 hover:bg-forest-700 hover:text-white')}>
                            {on ? <Check aria-hidden className="size-4" /> : <Plus aria-hidden className="size-4" />}{on ? t.tpChosen : t.tpChoose}
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <div ref={cardRef} className="scroll-mt-28">
          <div className="rounded-3xl border border-sand-200 bg-white shadow-[0_14px_40px_-22px_rgba(18,21,48,.45)] lg:sticky lg:top-36 xl:top-40">
            <div className="border-b border-sand-200 p-5" data-testid="tour-summary">
              <p className="text-lg font-bold text-forest-950">{t.tpYourBooking}</p>
              <p className="mt-1 text-sm text-ink-600">{start ? <>{fmtDay(start)}{end && end !== start ? ` → ${fmtDay(end)}` : ''}{length ? ` · ${length}` : ''}</> : <button type="button" className="font-semibold text-forest-800 underline" onClick={() => { openCalendar(); document.getElementById('availability')?.scrollIntoView({ behavior: 'smooth' }); }}>{t.tpSetDate}</button>}</p>
              <p className="text-sm text-ink-600">{guestText}</p>
              {pick ? (
                <>
                  <div className="mt-3 flex items-start justify-between gap-3 text-sm">
                    <span className="min-w-0"><b className="block text-forest-950">{pick.name}</b>{pick.price ? <span className="text-xs text-ink-500">{t.ppEach.replace('{price}', money(pick.price)).replace('{n}', n(adults))}</span> : null}</span>
                    {gross ? <span className="whitespace-nowrap font-semibold text-ink-800">{money(gross)}</span> : null}
                  </div>
                  {gross && promo?.discount ? <p className="mt-1.5 flex justify-between text-sm font-semibold text-forest-700" data-testid="promo-discount"><span>{t.discountLabel} ({promo.code})</span><span>−{money(promo.discount)}</span></p> : null}
                  {gross ? <div className="mt-3 flex items-center justify-between border-t border-sand-200 pt-3"><span className="font-semibold text-forest-950">{t.total}</span><b className="text-2xl text-ember-700" data-testid="booking-estimate">{money(total)}</b></div>
                    : <p className="mt-3 rounded-xl bg-sand-50 px-3 py-3 text-sm text-ink-600">{t.estimateNote}</p>}
                  {children ? <p className="mt-2 text-xs text-ink-500">{t.tpChildNote}</p> : null}
                </>
              ) : <p className="mt-3 rounded-xl bg-sand-50 px-3 py-3 text-sm text-ink-600">{t.tpPickFirst}</p>}
            </div>

            <form noValidate className="p-5" data-testid="booking-form"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!pick) { setNeed(true); listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
                const d = await submit(e.currentTarget, { locale, item: pick.item, check_in: start || '', check_out: end || '', adults, children, promo_code: promo?.code || undefined });
                if (d?.url) router.push(String(d.url));
              }}>
              <Honeypot />
              <p className="font-semibold text-forest-950">{t.stayYourDetails}</p>
              <div className="mt-2 grid gap-3">
                <Field label={t.name} htmlFor="bk-name" error={fe('name')}><input id="bk-name" name="name" className={inputCls(fe('name'))} autoComplete="name" maxLength={120} aria-invalid={!!fe('name')} /></Field>
                <Field label={t.mobileWa} htmlFor="bk-phone" error={fe('phone')}><input id="bk-phone" name="phone" type="tel" inputMode="tel" className={inputCls(fe('phone'))} autoComplete="tel" placeholder="01XXXXXXXXX" aria-invalid={!!fe('phone')} /></Field>
                <Field label={t.emailOptional} htmlFor="bk-email" error={fe('email')}><input id="bk-email" name="email" type="email" className={inputCls(fe('email'))} autoComplete="email" aria-invalid={!!fe('email')} /></Field>
                {showNote ? <Field label={t.messageOptional} htmlFor="bk-msg"><textarea id="bk-msg" name="message" rows={3} className={inputCls()} maxLength={3000} /></Field> : null}
              </div>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
                {showNote ? null : <button type="button" onClick={() => setShowNote(true)} className="inline-flex items-center gap-1.5 font-semibold text-forest-800 underline-offset-2 hover:underline"><Plus aria-hidden className="size-4" />{t.addNote}</button>}
                {showPromo ? null : <button type="button" onClick={() => setShowPromo(true)} className="inline-flex items-center gap-1.5 font-semibold text-forest-800 underline-offset-2 hover:underline" data-testid="promo-toggle"><TicketPercent aria-hidden className="size-4" />{t.promoToggle}</button>}
              </div>
              {promo ? (
                <p className="mt-3 flex items-center justify-between gap-2 rounded-md bg-forest-50 px-3 py-2 text-sm text-forest-900" data-testid="promo-applied">
                  <span className="flex min-w-0 items-center gap-2 font-semibold"><TicketPercent aria-hidden className="size-4 shrink-0" />{t.promoApplied.replace('{code}', promo.code)}</span>
                  <button type="button" onClick={() => { setWant(''); setPromoText(''); }} className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-ink-500 hover:text-ember-700"><X aria-hidden className="size-3.5" />{t.remove}</button>
                </p>
              ) : showPromo ? (
                <div className="mt-3">
                  <label htmlFor="bk-promo" className="sr-only">{t.havePromo}</label>
                  <div className="flex gap-2">
                    <input id="bk-promo" value={promoText} onChange={(e) => setPromoText(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 40))}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (promoText.length >= 3) setWant(promoText); } }}
                      autoComplete="off" placeholder={t.havePromo} aria-invalid={!!promoErr} className={cn(inputCls(promoErr || undefined), 'min-w-0 flex-1 uppercase')} />
                    <button type="button" disabled={promoText.length < 3 || promoBusy} onClick={() => { if (promoText === want) setWant(''); setTimeout(() => setWant(promoText), 0); }} className="inline-flex shrink-0 items-center gap-1 rounded-md bg-forest-800 px-4 text-sm font-semibold text-white hover:bg-forest-900 disabled:opacity-50">{promoBusy ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}{t.apply}</button>
                  </div>
                  {promoErr ? <p role="alert" className="mt-1.5 text-xs text-ember-700">{promoErr}</p> : null}
                </div>
              ) : null}
              {['item', 'check_in', 'check_out', 'adults', 'children', 'promo_code'].map((k) => fe(k) ? <p key={k} role="alert" className="mt-3 text-sm text-ember-700">{fe(k)}</p> : null)}
              {state.status === 'error' && !state.fields ? <p role="alert" className="mt-3 text-sm text-ember-700">{(t as Record<string, string>)[state.error || ''] || t.serverError}</p> : null}
              <button type="submit" disabled={state.status === 'sending' || state.status === 'done'} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full bg-ember-600 px-5 py-3.5 font-bold text-white shadow-lg shadow-ember-600/25 hover:bg-ember-700 disabled:opacity-70" data-testid="tour-submit">
                {state.status === 'sending' || state.status === 'done' ? <Loader2 aria-hidden className="size-4 animate-spin" /> : payNext ? <Lock aria-hidden className="size-4" /> : null}
                {state.status === 'sending' ? t.submitting : payNext ? t.stayBook : t.sendRequest}
              </button>
              <p className="mt-3 flex gap-2 text-xs text-ink-500"><ShieldCheck aria-hidden className="mt-0.5 size-3.5 shrink-0 text-forest-700" />{payNext ? t.stayPayNote : t.bookingFormNote}</p>
            </form>
            {enquiry ? <div className="px-5 pb-5">{enquiry}</div> : null}
          </div>
        </div>
      </div>

      {/* Phones: price and a jump to the booking card */}
      <div className="fixed inset-x-0 bottom-0 z-40 flex items-center gap-3 border-t border-sand-200 bg-white/95 px-4 py-3 shadow-[0_-8px_30px_-12px_rgba(0,0,0,.25)] backdrop-blur lg:hidden">
        <p className="min-w-0 flex-1 text-sm leading-tight">
          <span className="block truncate text-xs text-ink-500">{pick ? pick.name : t.tpPackages}</span>
          {gross ? <b className="text-lg text-ember-700">{money(total)}</b> : <b className="text-forest-950">{pick ? t.tpNoPrice : guestText}</b>}
        </p>
        <button type="button" onClick={() => (pick ? cardRef : listRef).current?.scrollIntoView({ behavior: 'smooth', block: 'start' })} className="rounded-full bg-ember-600 px-5 py-2.5 text-sm font-bold text-white">{pick ? t.stayContinue : t.tpChoose}</button>
      </div>

      <LightboxDialog shots={box ? picks[box.pick].images.map((src, i) => ({ src, alt: `${picks[box.pick].name} ${i + 1}` })) : []} index={box ? box.i : null} onIndex={(i) => setBox((b) => (i === null || !b ? null : { ...b, i }))} />
    </section>
  );
}
