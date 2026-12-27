'use client';

import { readTrip } from '@/lib/trip-prefill';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, CalendarCheck2, CalendarDays, Check, Loader2, Lock, Minus, Plus, ShieldCheck, Sun, TicketPercent, Users, X } from 'lucide-react';
import { DateInput } from '@/components/DateInput';
import { dhakaToday, dmy } from '@/lib/dates';
import { Field, inputCls as baseInput } from './fields';
import { Honeypot, useFormSubmit } from './useFormSubmit';
import { digits, formatMoney, type Locale } from '@/lib/i18n';
import type { Dict } from '@/lib/dictionary';
import { cn } from '@/lib/cn';

export type BookOption = { key: string; type: string; title: string; price: number | null; currency: string };
export type PayOption = { code: string; kind: 'manual' | 'online'; title: string; instructions: string; details: [string, string][] };
export type PayMode = 'optional' | 'required' | 'off';

/** Roomier fields than the other forms: this is the one guests must finish. */
const inputCls = (error?: string) => cn(baseInput(error), 'h-12 rounded-xl');

type Props = {
  locale: Locale;
  t: Dict;
  options?: BookOption[];
  fixed?: BookOption;
  methods: PayOption[];
  payMode?: PayMode;
  advancePercent?: number;
  idPrefix?: string;
  defaults?: { item?: string; date?: string; adults?: string; children?: string; destination?: string; promo?: string };
  showRooms?: boolean;
};

function Stepper({ step, labels, locale }: { step: number; labels: string[]; locale: Locale }) {
  return (
    <ol className="mb-6 flex items-center gap-2" aria-label="Booking steps">
      {labels.map((l, i) => (
        <li key={l} className={cn('flex min-w-0 items-center gap-2', i < labels.length - 1 && 'flex-1')} aria-current={i === step ? 'step' : undefined}>
          <span className={cn('grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold transition', i < step ? 'bg-forest-800 text-white' : i === step ? 'bg-ember-600 text-white ring-4 ring-ember-600/15' : 'bg-sand-200 text-ink-500')}>
            {i < step ? <Check aria-hidden className="size-3.5" /> : digits(i + 1, locale)}
          </span>
          {i === step ? <span className="truncate text-sm font-bold text-forest-950">{l}</span> : <span className="sr-only">{l}</span>}
          {i < labels.length - 1 ? <span className={cn('h-0.5 min-w-2 flex-1 rounded', i < step ? 'bg-forest-700' : 'bg-sand-200')} /> : null}
        </li>
      ))}
    </ol>
  );
}

function Counter({ id, label, value, min, onChange }: { id: string; label: string; value: number; min: number; onChange: (n: number) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-ink-700">{label}</label>
      <div className="flex h-12 items-center rounded-xl border border-sand-300 bg-white transition focus-within:border-forest-600">
        <button type="button" aria-label={`${label} −`} onClick={() => onChange(Math.max(min, value - 1))} className="grid h-full w-11 shrink-0 place-items-center rounded-l-xl text-forest-800 hover:bg-forest-50 disabled:opacity-30" disabled={value <= min}><Minus aria-hidden className="size-4" /></button>
        <input id={id} inputMode="numeric" value={value} onChange={(e) => onChange(Math.max(min, Math.min(500, Number(e.target.value.replace(/\D/g, '')) || min)))} className="w-full min-w-0 bg-transparent text-center text-lg font-bold tabular-nums outline-none" />
        <button type="button" aria-label={`${label} +`} onClick={() => onChange(Math.min(500, value + 1))} className="grid h-full w-11 shrink-0 place-items-center rounded-r-xl text-forest-800 hover:bg-forest-50"><Plus aria-hidden className="size-4" /></button>
      </div>
    </div>
  );
}

export function BookingForm({ locale, t, options = [], fixed, methods, payMode = 'optional', idPrefix = 'bk', defaults, showRooms }: Props) {
  const id = idPrefix;
  const router = useRouter();
  const { state, submit } = useFormSubmit('/api/public/booking');
  const [step, setStep] = useState(0);
  const [item, setItem] = useState(fixed?.key || defaults?.item || '');
  const [destination, setDestination] = useState(defaults?.destination || '');
  const [checkIn, setCheckIn] = useState(defaults?.date || '');
  const [checkOut, setCheckOut] = useState('');
  const [adults, setAdults] = useState(Number(defaults?.adults) || 2);
  const [children, setChildren] = useState(Number(defaults?.children) || 0);
  const [rooms, setRooms] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [showNote, setShowNote] = useState(false);
  const [showPromo, setShowPromo] = useState(!!defaults?.promo);
  // Payment is the next page (not part of this form) when the booking has a price and a way to pay.
  const canPay = payMode !== 'off' && methods.some((m) => m.code !== 'cash');
  const [local, setLocal] = useState<Record<string, string>>({});
  // Promo code: `want` is the code the guest asked for; the server says whether it applies.
  const [promoText, setPromoText] = useState((defaults?.promo || '').toUpperCase().slice(0, 40));
  const [want, setWant] = useState((defaults?.promo || '').toUpperCase().slice(0, 40));
  const [promo, setPromo] = useState<{ code: string; discount: number } | null>(null);
  const [promoErr, setPromoErr] = useState('');
  const [promoBusy, setPromoBusy] = useState(false);

  const today = dhakaToday();
  const dayTrip = !!checkIn && checkIn === checkOut;
  // Date and travellers the guest already chose in the search box (or in the link) fill the form in.
  useEffect(() => {
    if (defaults?.date) return;
    const trip = readTrip();
    if (trip.date) setCheckIn(trip.date);
    if (trip.adults && !defaults?.adults) setAdults(trip.adults);
    if (trip.children && !defaults?.children) setChildren(trip.children);
  }, [defaults?.date, defaults?.adults, defaults?.children]);
  const selected = fixed || options.find((o) => o.key === item);
  const isProperty = selected ? ['resort', 'houseboat'].includes(selected.type) : !!showRooms;
  const isVisa = selected?.type === 'visa';
  const cur = selected?.currency || 'BDT';
  const gross = selected?.price ? selected.price * Math.max(1, adults) : null;
  const estimate = gross ? Math.max(0, gross - (promo?.discount || 0)) : null;
  const payNext = canPay;
  const itemKey = fixed?.key || (item && item !== '__other' ? item : '');

  // Re-check the code whenever the package or traveller count changes the price.
  useEffect(() => {
    if (!want) { setPromo(null); setPromoErr(''); return; }
    const ctrl = new AbortController();
    setPromoBusy(true);
    fetch('/api/public/promo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctrl.signal, body: JSON.stringify({ code: want, item: itemKey || undefined, adults, locale }) })
      .then((r) => r.json())
      .then((d) => {
        if (d?.ok) { setPromo({ code: d.code, discount: Number(d.discount) || 0 }); setPromoErr(''); }
        else { setPromo(null); setPromoErr(d?.error === 'promoMinAmount' && d.min ? (t.promoMinAmount || '').replace('{amount}', formatMoney(d.min, cur, locale)) : (t as Record<string, string>)[d?.error] || t.promoInvalid); }
      })
      .catch((e) => { if (e?.name !== 'AbortError') { setPromo(null); setPromoErr(t.serverError); } })
      .finally(() => setPromoBusy(false));
    return () => ctrl.abort();
  }, [want, itemKey, adults, locale, t, cur]);
  const money = (n: number) => formatMoney(n, cur, locale);
  const labels = payNext ? [t.stepTrip, t.stepDetails, t.stepPayment] : [t.stepTrip, t.stepDetails];
  const last = 1;

  const serverErr = (k: string) => state.fields?.[k];
  const err = (k: string) => {
    const code = local[k] || serverErr(k);
    if (!code) return undefined;
    return (t as Record<string, string>)[code] || t.required;
  };
  const groups = useMemo(() => {
    const label: Record<string, string> = { tour: t.groupTours, event: t.groupEvents, resort: t.groupResorts, houseboat: t.groupHouseboats };
    return ['tour', 'event', 'resort', 'houseboat'].map((type) => ({ label: label[type], items: options.filter((o) => o.type === type) })).filter((g) => g.items.length);
  }, [options, t]);

  function check(s: number): boolean {
    const e: Record<string, string> = {};
    if (s === 0) {
      if (!fixed && !item) e.item = 'required';
      if (!fixed && item === '__other' && destination.trim().length < 2) e.destination = 'required';
      if (checkIn && checkOut && checkOut < checkIn) e.check_out = 'checkOutBeforeIn';
    }
    if (s === 1) {
      if (name.trim().length < 2) e.name = 'required';
      if (!/^(\+?88)?01[3-9]\d{8}$/.test(phone.replace(/[\s\-()]/g, '')) && !/^\+\d{8,15}$/.test(phone.replace(/[\s\-()]/g, ''))) e.phone = 'invalidPhone';
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) e.email = 'invalidEmail';
    }
    setLocal(e);
    return !Object.keys(e).length;
  }

  function next() {
    if (!check(step)) return;
    setStep(step + 1);
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (step < last) { next(); return; }
    if (!check(step)) return;
    const data = await submit(e.currentTarget, {
      locale, item: item && item !== '__other' ? item : undefined, destination: item === '__other' ? destination : undefined,
      name, phone, email, message, check_in: checkIn, check_out: checkOut, adults, children, rooms,
      promo_code: promo?.code || undefined,
    });
    if (data?.url) { router.push(String(data.url)); return; }
  }

  // Server-side field errors: jump back to the step that holds the field.
  const fieldKeys = state.status === 'error' && state.fields ? Object.keys(state.fields).join(',') : '';
  useEffect(() => {
    if (!fieldKeys) return;
    const f = fieldKeys.split(',');
    if (f.some((k) => ['item', 'destination', 'check_in', 'check_out', 'adults', 'children', 'rooms'].includes(k))) setStep(0);
    else if (f.some((k) => ['name', 'phone', 'email', 'promo_code'].includes(k))) setStep(1);
    if (f.includes('promo_code')) { setPromo(null); setPromoErr((t as Record<string, string>)[state.fields?.promo_code || ''] || t.promoInvalid); }
  }, [fieldKeys]);

  const promoBox = (
    <div className="text-sm">
      {promo ? (
        <div className="flex items-center justify-between gap-2 rounded-md bg-forest-50 px-3 py-2 text-forest-900" data-testid="promo-applied">
          <span className="flex min-w-0 items-center gap-2 font-semibold"><TicketPercent aria-hidden className="size-4 shrink-0" />{t.promoApplied.replace('{code}', promo.code)}</span>
          <button type="button" onClick={() => { setWant(''); setPromoText(''); }} className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-ink-500 hover:text-ember-700"><X aria-hidden className="size-3.5" />{t.remove}</button>
        </div>
      ) : !showPromo ? (
        <button type="button" onClick={() => setShowPromo(true)} className="inline-flex items-center gap-1.5 font-semibold text-forest-800 underline-offset-2 hover:underline" data-testid="promo-toggle"><TicketPercent aria-hidden className="size-4" />{t.promoToggle}</button>
      ) : (
        <div>
          <label htmlFor={`${id}-promo`} className="sr-only">{t.havePromo}</label>
          <div className="flex gap-2">
            <input id={`${id}-promo`} value={promoText} onChange={(e) => setPromoText(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 40))}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (promoText.length >= 3) setWant(promoText); } }}
              autoComplete="off" placeholder={t.havePromo} aria-invalid={!!promoErr} aria-describedby={promoErr ? `${id}-promo-err` : undefined}
              className={`${inputCls(promoErr || undefined)} min-w-0 flex-1 font-mono uppercase`} />
            <button type="button" disabled={promoText.length < 3 || promoBusy} onClick={() => { if (promoText === want) setWant(''); setTimeout(() => setWant(promoText), 0); }}
              className="inline-flex h-12 shrink-0 items-center gap-1 rounded-xl bg-forest-800 px-4 text-sm font-semibold text-white hover:bg-forest-900 disabled:opacity-50">
              {promoBusy ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}{t.apply}
            </button>
          </div>
          {promoErr ? <p id={`${id}-promo-err`} role="alert" className="mt-1.5 text-xs text-ember-700">{promoErr}</p> : null}
        </div>
      )}
      {promo && !promo.discount ? <p className="mt-1.5 text-xs text-ink-500">{t.promoLater}</p> : null}
    </div>
  );

  // One quiet line with the trip and the price the guest is about to pay for.
  const summary = (
    <div className="rounded-xl border-l-4 border-ember-600 bg-forest-50 px-4 py-3.5 text-sm">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="line-clamp-2 font-bold text-forest-950">{selected?.title || destination || t.choosePackage}</p>
          <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-ink-700">
            <span className="inline-flex items-center gap-1"><CalendarDays aria-hidden className="size-3.5 text-forest-700" />{checkIn ? digits(dmy(checkIn), locale) : t.notSet}{dayTrip ? ` · ${t.dayTrip}` : checkOut ? ` → ${digits(dmy(checkOut), locale)}` : ''}</span>
            <span className="inline-flex items-center gap-1"><Users aria-hidden className="size-3.5 text-forest-700" />{digits(adults, locale)} {t.adultsShort}{children ? `, ${digits(children, locale)} ${t.childrenShort}` : ''}</span>
          </p>
        </div>
        {estimate ? <p className="shrink-0 text-right font-display text-xl font-bold tabular-nums text-forest-950" data-testid="summary-total">{money(estimate)}</p> : null}
      </div>
      {gross && promo?.discount ? <p className="mt-1 flex justify-between text-xs font-semibold text-forest-700" data-testid="promo-discount"><span>{t.discountLabel} ({promo.code})</span><span>−{money(promo.discount)}</span></p> : null}
    </div>
  );

  return (
    <form noValidate onSubmit={onSubmit} className="relative" data-testid="booking-form">
      <Honeypot />
      <Stepper step={step} labels={labels} locale={locale} />
      {state.status === 'error' ? (
        <p role="alert" className="mb-4 rounded-md bg-ember-50 px-4 py-3 text-sm text-ember-700">
          {state.error === 'tooMany' ? t.tooMany : state.error === 'formError' ? t.formError : state.error === 'payRequired' ? t.payRequiredError : state.error === 'trxUsed' ? t.trxUsed : state.error === 'promo' ? t.formError : t.serverError}
        </p>
      ) : null}

      {/* Step 1: trip */}
      <div hidden={step !== 0} className="grid gap-4">
        {fixed ? null : (
          <Field label={t.packageOrDestination} htmlFor={`${id}-item`} error={err('item')}>
            <select id={`${id}-item`} value={item} onChange={(e) => setItem(e.target.value)} className={inputCls(err('item'))} aria-invalid={!!err('item')}>
              <option value="">{t.choosePackage}</option>
              {groups.map((g) => (
                <optgroup key={g.label} label={g.label}>
                  {g.items.map((o) => <option key={o.key} value={o.key}>{o.title}{o.price ? ` · ${formatMoney(o.price, o.currency, locale)}` : ''}</option>)}
                </optgroup>
              ))}
              <option value="__other">{t.otherDestination}</option>
            </select>
          </Field>
        )}
        {!fixed && item === '__other' ? (
          <Field label={t.typeDestination} htmlFor={`${id}-dest`} error={err('destination')}>
            <input id={`${id}-dest`} value={destination} onChange={(e) => setDestination(e.target.value)} className={inputCls(err('destination'))} />
          </Field>
        ) : null}
        <div className="grid items-end gap-4 sm:grid-cols-2">
          <Field label={isVisa ? t.travelDate : t.bkCheckIn} htmlFor={`${id}-in`} error={err('check_in')}>
            <DateInput id={`${id}-in`} min={today} value={checkIn} lang={locale} onChange={(v) => { setCheckIn(v); if (checkOut && (dayTrip || v > checkOut)) setCheckOut(dayTrip ? v : ''); }} className={inputCls(err('check_in'))} />
          </Field>
          {isVisa ? null : <Field label={t.bkCheckOut} htmlFor={`${id}-out`} error={err('check_out')}>
            <DateInput id={`${id}-out`} min={checkIn || today} value={checkOut} lang={locale} onChange={setCheckOut} quick={checkIn ? [{ label: t.dayTripBtn, value: checkIn }] : undefined} className={inputCls(err('check_out'))} aria-invalid={!!err('check_out')} />
          </Field>}
          {checkIn && !isVisa ? (
            <button type="button" aria-pressed={dayTrip} onClick={() => setCheckOut(dayTrip ? '' : checkIn)} data-testid="day-trip-toggle"
              className={cn('-mt-1 inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold ring-1 transition sm:col-span-2', dayTrip ? 'bg-forest-800 text-white ring-forest-800' : 'bg-forest-50 text-forest-900 ring-forest-100 hover:ring-forest-600')}>
              {dayTrip ? <Check aria-hidden className="size-4" /> : <Sun aria-hidden className="size-4" />}{t.dayTripBtn}
            </button>
          ) : null}
        </div>
        <div className={cn('grid gap-3', isProperty ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2')}>
          <Counter id={`${id}-adults`} label={t.adults} value={adults} min={1} onChange={setAdults} />
          <Counter id={`${id}-children`} label={t.children} value={children} min={0} onChange={setChildren} />
          {isProperty ? (
            <Field label={t.bkRooms} htmlFor={`${id}-rooms`}>
              <input id={`${id}-rooms`} inputMode="numeric" value={rooms} onChange={(e) => setRooms(e.target.value.replace(/\D/g, '').slice(0, 3))} className={inputCls()} />
            </Field>
          ) : null}
        </div>
        {estimate ? (
          <div className="flex items-center justify-between gap-4 rounded-xl bg-forest-50 px-4 py-3.5">
            <div><p className="text-sm font-semibold text-forest-900">{t.estimatedTotal}</p><p className="text-xs text-ink-500">{t.estimateNote}</p></div>
            <p className="shrink-0 font-display text-2xl font-bold tabular-nums text-forest-950" data-testid="booking-estimate">{money(estimate)}</p>
          </div>
        ) : null}
      </div>

      {/* Step 2: contact */}
      <div hidden={step !== 1} className="grid gap-4">
        <Field label={t.name} htmlFor={`${id}-name`} error={err('name')}>
          <input id={`${id}-name`} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className={inputCls(err('name'))} aria-invalid={!!err('name')} />
        </Field>
        <div className="grid gap-4">
          <Field label={t.mobileWa} htmlFor={`${id}-phone`} error={err('phone')}>
            <input id={`${id}-phone`} type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" placeholder="01XXXXXXXXX" className={inputCls(err('phone'))} aria-invalid={!!err('phone')} />
          </Field>
          <Field label={t.emailOptional} htmlFor={`${id}-email`} error={err('email')}>
            <input id={`${id}-email`} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className={inputCls(err('email'))} aria-invalid={!!err('email')} />
          </Field>
        </div>
        {showNote ? (
          <Field label={t.messageOptional} htmlFor={`${id}-msg`}>
            <textarea id={`${id}-msg`} rows={3} value={message} onChange={(e) => setMessage(e.target.value)} className={cn(inputCls(), 'h-auto')} autoFocus />
          </Field>
        ) : null}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
          {!showNote ? <button type="button" onClick={() => setShowNote(true)} className="inline-flex items-center gap-1.5 font-semibold text-forest-800 underline-offset-2 hover:underline"><Plus aria-hidden className="size-4" />{t.addNote}</button> : null}
          {showPromo || promo ? null : promoBox}
        </div>
        {showPromo || promo ? promoBox : null}
        {summary}
      </div>

      <div className="mt-5 flex gap-2">
        {step > 0 ? (
          <button type="button" onClick={() => { setLocal({}); setStep(step - 1); }} className="inline-flex h-[3.25rem] items-center justify-center gap-1 rounded-xl border border-sand-300 px-4 font-semibold text-forest-900">
            <ArrowLeft aria-hidden className="size-4" /><span className="sr-only sm:not-sr-only">{t.back}</span>
          </button>
        ) : null}
        <button type="submit" disabled={state.status === 'sending' || state.status === 'done'} className="inline-flex h-[3.25rem] flex-1 items-center justify-center gap-2 rounded-xl bg-ember-600 text-base font-bold text-white shadow-lg shadow-ember-600/20 transition hover:bg-ember-700 disabled:opacity-70">
          {state.status === 'sending' || state.status === 'done' ? <Loader2 aria-hidden className="size-4 animate-spin" /> : step < last ? null : payNext ? <Lock aria-hidden className="size-4" /> : <CalendarCheck2 aria-hidden className="size-5" />}
          {state.status === 'sending' ? t.submitting : step < last ? t.continue : payNext ? t.continueToPay : t.sendRequest}
          {step < last && state.status !== 'sending' ? <ArrowRight aria-hidden className="size-4" /> : null}
        </button>
      </div>
      <p className="mt-3 flex items-start gap-2 text-xs text-ink-500"><ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-forest-700" />{payNext ? t.bookingFormNoteDraft : t.bookingFormNote}</p>
    </form>
  );
}
