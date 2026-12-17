'use client';

import { readTrip } from '@/lib/trip-prefill';
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, CalendarCheck2, Check, Clock3, Copy, Loader2, Minus, Plus, ShieldCheck, TicketPercent, X } from 'lucide-react';
import { Field, inputCls } from './fields';
import { Honeypot, useFormSubmit } from './useFormSubmit';
import { formatMoney, type Locale } from '@/lib/i18n';
import type { Dict } from '@/lib/dictionary';
import { cn } from '@/lib/cn';

export type BookOption = { key: string; type: string; title: string; price: number | null; currency: string };
export type PayOption = { code: string; kind: 'manual' | 'online'; title: string; instructions: string; details: [string, string][] };
export type PayMode = 'optional' | 'required' | 'off';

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

/** Brand colour chips for wallets (colour only, no logos). */
const CHIP: Record<string, string> = { bkash: 'bg-[#e2136e]', nagad: 'bg-[#f7941d]', rocket: 'bg-[#8c3494]', bank: 'bg-river-700', cash: 'bg-forest-700' };

function Stepper({ step, labels }: { step: number; labels: string[] }) {
  return (
    <ol className="mb-5 flex items-center gap-1.5" aria-label="Booking steps">
      {labels.map((l, i) => (
        <li key={l} className="flex min-w-0 flex-1 items-center gap-1.5" aria-current={i === step ? 'step' : undefined}>
          <span className={cn('grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold', i < step ? 'bg-forest-700 text-white' : i === step ? 'bg-ember-600 text-white' : 'bg-sand-200 text-ink-500')}>
            {i < step ? <Check aria-hidden className="size-3.5" /> : i + 1}
          </span>
          <span className={cn('truncate text-xs font-semibold', i === step ? 'text-forest-950' : 'hidden text-ink-500 min-[400px]:inline')}>{l}</span>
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
      <div className="flex h-[46px] items-center rounded-md border border-sand-300 bg-white">
        <button type="button" aria-label={`${label} −`} onClick={() => onChange(Math.max(min, value - 1))} className="grid h-full w-10 place-items-center text-forest-800 disabled:opacity-30" disabled={value <= min}><Minus aria-hidden className="size-4" /></button>
        <input id={id} inputMode="numeric" value={value} onChange={(e) => onChange(Math.max(min, Math.min(500, Number(e.target.value.replace(/\D/g, '')) || min)))} className="w-full min-w-0 bg-transparent text-center font-semibold outline-none" />
        <button type="button" aria-label={`${label} +`} onClick={() => onChange(Math.min(500, value + 1))} className="grid h-full w-10 place-items-center text-forest-800"><Plus aria-hidden className="size-4" /></button>
      </div>
    </div>
  );
}

export function BookingForm({ locale, t, options = [], fixed, methods, payMode = 'optional', advancePercent = 30, idPrefix = 'bk', defaults, showRooms }: Props) {
  const id = idPrefix;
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
  const manual = methods.filter((m) => m.kind === 'manual');
  const wallets = manual.filter((m) => m.code !== 'cash');
  const showPayment = payMode !== 'off' && wallets.length > 0;
  const [pay, setPay] = useState<string>(payMode !== 'off' && wallets[0] ? wallets[0].code : '');
  const [amount, setAmount] = useState('');
  const [trx, setTrx] = useState('');
  const [sender, setSender] = useState('');
  const [local, setLocal] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState('');
  // Promo code: `want` is the code the guest asked for; the server says whether it applies.
  const [promoText, setPromoText] = useState((defaults?.promo || '').toUpperCase().slice(0, 40));
  const [want, setWant] = useState((defaults?.promo || '').toUpperCase().slice(0, 40));
  const [promo, setPromo] = useState<{ code: string; discount: number } | null>(null);
  const [promoErr, setPromoErr] = useState('');
  const [promoBusy, setPromoBusy] = useState(false);

  const today = new Date().toISOString().slice(0, 10);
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
  const cur = selected?.currency || 'BDT';
  const gross = selected?.price ? selected.price * Math.max(1, adults) : null;
  const estimate = gross ? Math.max(0, gross - (promo?.discount || 0)) : null;
  const advance = estimate ? Math.ceil((estimate * advancePercent) / 100) : null;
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
  const method = wallets.find((m) => m.code === pay);
  const labels = showPayment ? [t.stepTrip, t.stepDetails, t.stepPayment] : [t.stepTrip, t.stepDetails];
  const last = labels.length - 1;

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
    if (s === 2 && pay) {
      if (!(Number(amount) > 0)) e.pay_amount = 'required';
      if (trx.trim().length < 4) e.trx_id = 'required';
    }
    if (s === 2 && payMode === 'required' && !pay) e.pay_method = 'required';
    setLocal(e);
    return !Object.keys(e).length;
  }

  function next() {
    if (!check(step)) return;
    if (step === 1 && showPayment && !amount && advance) setAmount(String(advance));
    setStep(step + 1);
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (step < last) { next(); return; }
    if (!check(step)) return;
    const data = await submit(e.currentTarget, {
      locale, item: item && item !== '__other' ? item : undefined, destination: item === '__other' ? destination : undefined,
      name, phone, email, message, check_in: checkIn, check_out: checkOut, adults, children, rooms,
      preferred_payment: pay || undefined,
      pay_method: pay || undefined, pay_amount: pay ? amount : undefined, trx_id: pay ? trx : undefined, sender: pay ? sender : undefined,
      promo_code: promo?.code || undefined,
    });
    if (data?.url) { window.location.assign(String(data.url)); return; }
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

  const summary = (s: number) => (
    <div className="rounded-lg border border-sand-200 bg-sand-50 p-3 text-sm">
      <p className="font-semibold text-forest-950">{selected?.title || destination || t.choosePackage}</p>
      <p className="mt-0.5 text-ink-500">{checkIn || t.notSet}{checkOut ? ` → ${checkOut}` : ''} · {adults} {t.adultsShort}{children ? `, ${children} ${t.childrenShort}` : ''}</p>
      {gross && promo?.discount ? (
        <>
          <p className="mt-1 flex justify-between text-ink-500"><span>{t.subtotal || t.estimatedTotal}</span><span>{money(gross)}</span></p>
          <p className="flex justify-between font-semibold text-forest-700" data-testid="promo-discount"><span>{t.discountLabel} ({promo.code})</span><span>−{money(promo.discount)}</span></p>
        </>
      ) : null}
      {estimate ? <p className="mt-1 flex justify-between font-semibold text-forest-900"><span>{t.estimatedTotal}</span><span data-testid="summary-total">{money(estimate)}</span></p> : null}
      <div className="mt-3 border-t border-dashed border-sand-300 pt-3">
        {promo ? (
          <div className="flex items-center justify-between gap-2 rounded-md bg-forest-50 px-3 py-2 text-forest-900" data-testid="promo-applied">
            <span className="flex min-w-0 items-center gap-2 font-semibold"><TicketPercent aria-hidden className="size-4 shrink-0" />{t.promoApplied.replace('{code}', promo.code)}</span>
            <button type="button" onClick={() => { setWant(''); setPromoText(''); }} className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-ink-500 hover:text-ember-700"><X aria-hidden className="size-3.5" />{t.remove}</button>
          </div>
        ) : (
          <div>
            <label htmlFor={`${id}-promo-${s}`} className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-ink-700"><TicketPercent aria-hidden className="size-3.5" />{t.havePromo}</label>
            <div className="flex gap-2">
              <input id={`${id}-promo-${s}`} value={promoText} onChange={(e) => setPromoText(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 40))}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (promoText.length >= 3) setWant(promoText); } }}
                autoComplete="off" placeholder="EID2026" aria-invalid={!!promoErr} aria-describedby={promoErr ? `${id}-promo-err-${s}` : undefined}
                className={`${inputCls(promoErr || undefined)} h-10 min-w-0 flex-1 font-mono uppercase`} />
              <button type="button" disabled={promoText.length < 3 || promoBusy} onClick={() => { if (promoText === want) setWant(''); setTimeout(() => setWant(promoText), 0); }}
                className="inline-flex h-10 shrink-0 items-center gap-1 rounded-md bg-forest-800 px-3 text-sm font-semibold text-white hover:bg-forest-900 disabled:opacity-50">
                {promoBusy ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}{t.apply}
              </button>
            </div>
            {promoErr ? <p id={`${id}-promo-err-${s}`} role="alert" className="mt-1.5 text-xs text-ember-700">{promoErr}</p> : null}
          </div>
        )}
        {promo && !promo.discount ? <p className="mt-1.5 text-xs text-ink-500">{t.promoLater}</p> : null}
      </div>
    </div>
  );

  return (
    <form noValidate onSubmit={onSubmit} className="relative" data-testid="booking-form">
      <Honeypot />
      <Stepper step={step} labels={labels} />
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
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t.bkCheckIn} htmlFor={`${id}-in`} error={err('check_in')}>
            <input id={`${id}-in`} type="date" min={today} value={checkIn} onChange={(e) => setCheckIn(e.target.value)} className={inputCls(err('check_in'))} />
          </Field>
          <Field label={t.bkCheckOut} htmlFor={`${id}-out`} error={err('check_out')}>
            <input id={`${id}-out`} type="date" min={checkIn || today} value={checkOut} onChange={(e) => setCheckOut(e.target.value)} className={inputCls(err('check_out'))} aria-invalid={!!err('check_out')} />
          </Field>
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
          <div className="flex items-end justify-between rounded-lg bg-forest-50 px-4 py-3">
            <div><p className="text-sm font-semibold text-forest-900">{t.estimatedTotal}</p><p className="text-xs text-ink-500">{t.estimateNote}</p></div>
            <p className="font-display text-xl font-bold text-forest-900" data-testid="booking-estimate">{money(estimate)}</p>
          </div>
        ) : null}
      </div>

      {/* Step 2: contact */}
      <div hidden={step !== 1} className="grid gap-4">
        <Field label={t.name} htmlFor={`${id}-name`} error={err('name')}>
          <input id={`${id}-name`} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className={inputCls(err('name'))} aria-invalid={!!err('name')} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t.mobileWa} htmlFor={`${id}-phone`} error={err('phone')}>
            <input id={`${id}-phone`} type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" placeholder="01XXXXXXXXX" className={inputCls(err('phone'))} aria-invalid={!!err('phone')} />
          </Field>
          <Field label={t.emailOptional} htmlFor={`${id}-email`} error={err('email')}>
            <input id={`${id}-email`} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className={inputCls(err('email'))} aria-invalid={!!err('email')} />
          </Field>
        </div>
        <Field label={t.messageOptional} htmlFor={`${id}-msg`}>
          <textarea id={`${id}-msg`} rows={2} value={message} onChange={(e) => setMessage(e.target.value)} className={inputCls()} />
        </Field>
        {summary(1)}
      </div>

      {/* Step 3: payment */}
      {showPayment ? (
        <div hidden={step !== 2} className="grid gap-4">
          <div>
            <p className="text-sm font-semibold text-ink-700">{t.payAtBookingTitle}</p>
            <p className="text-xs text-ink-500">{t.payAtBookingText}</p>
          </div>
          <div role="radiogroup" aria-label={t.paymentMethod} className="grid gap-2">
            {wallets.map((m) => (
              <label key={m.code} className={cn('flex cursor-pointer items-center gap-3 rounded-lg border-2 px-3 py-2.5 transition', pay === m.code ? 'border-forest-700 bg-forest-50' : 'border-sand-200 hover:border-sand-300')}>
                <input type="radio" name="pay_choice" value={m.code} checked={pay === m.code} onChange={() => { setPay(m.code); if (!amount && advance) setAmount(String(advance)); }} className="sr-only" />
                <span className={cn('grid size-8 shrink-0 place-items-center rounded-md text-[11px] font-bold uppercase text-white', CHIP[m.code] || 'bg-forest-700')}>{m.title.slice(0, 2)}</span>
                <span className="flex-1 font-semibold text-ink-900">{m.title}</span>
                <span className={cn('grid size-5 place-items-center rounded-full border-2', pay === m.code ? 'border-forest-700 bg-forest-700' : 'border-sand-300')}>{pay === m.code ? <Check aria-hidden className="size-3 text-white" /> : null}</span>
              </label>
            ))}
            {payMode !== 'required' ? (
              <label className={cn('flex cursor-pointer items-center gap-3 rounded-lg border-2 px-3 py-2.5 transition', pay === '' ? 'border-forest-700 bg-forest-50' : 'border-sand-200 hover:border-sand-300')}>
                <input type="radio" name="pay_choice" value="" checked={pay === ''} onChange={() => setPay('')} className="sr-only" />
                <span className="grid size-8 shrink-0 place-items-center rounded-md bg-sand-200 text-forest-800"><Clock3 aria-hidden className="size-4" /></span>
                <span className="flex-1"><span className="block font-semibold text-ink-900">{t.payLaterTitle}</span><span className="block text-xs text-ink-500">{t.payLaterText}</span></span>
                <span className={cn('grid size-5 place-items-center rounded-full border-2', pay === '' ? 'border-forest-700 bg-forest-700' : 'border-sand-300')}>{pay === '' ? <Check aria-hidden className="size-3 text-white" /> : null}</span>
              </label>
            ) : null}
            {err('pay_method') ? <p className="text-sm text-ember-700">{err('pay_method')}</p> : null}
          </div>

          {method ? (
            <div className="grid gap-4 rounded-xl border border-sand-200 bg-white p-4" data-testid="pay-box">
              <ol className="grid gap-2 text-sm text-ink-700">
                {method.details.map(([k, v]) => (
                  <li key={k} className="flex items-center justify-between gap-2 rounded-md bg-sand-50 px-3 py-2">
                    <span className="min-w-0"><span className="block text-xs text-ink-500">{k}</span><b className="font-mono text-base text-ink-900">{v}</b></span>
                    <button type="button" onClick={async () => { await navigator.clipboard?.writeText(v).catch(() => {}); setCopied(v); setTimeout(() => setCopied(''), 1500); }} className="inline-flex shrink-0 items-center gap-1 rounded-md border border-sand-300 px-2 py-1 text-xs font-semibold text-forest-900">
                      {copied === v ? <Check aria-hidden className="size-3.5" /> : <Copy aria-hidden className="size-3.5" />}{copied === v ? t.copied : t.copy}
                    </button>
                  </li>
                ))}
              </ol>
              {method.instructions ? <p className="text-sm text-ink-700">{method.instructions}</p> : null}
              {estimate && advance ? (
                <div className="grid grid-cols-2 gap-2">
                  {[[t.advanceAmount, advance], [t.fullAmount, estimate]].map(([l, v]) => (
                    <button key={String(l)} type="button" onClick={() => setAmount(String(v))} className={cn('rounded-lg border-2 px-3 py-2 text-left', Number(amount) === v ? 'border-ember-600 bg-ember-50' : 'border-sand-200')}>
                      <span className="block text-xs text-ink-500">{l}</span><span className="font-bold text-ink-900">{money(Number(v))}</span>
                    </button>
                  ))}
                </div>
              ) : null}
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t.amountSent} htmlFor={`${id}-amt`} error={err('pay_amount')}>
                  <input id={`${id}-amt`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} className={inputCls(err('pay_amount'))} aria-invalid={!!err('pay_amount')} />
                </Field>
                <Field label={t.trxId} htmlFor={`${id}-trx`} error={err('trx_id')}>
                  <input id={`${id}-trx`} value={trx} onChange={(e) => setTrx(e.target.value.toUpperCase().replace(/\s/g, ''))} autoComplete="off" placeholder="8N7A6B5C4D" className={`${inputCls(err('trx_id'))} font-mono`} aria-invalid={!!err('trx_id')} />
                </Field>
                <Field label={t.senderNumber} htmlFor={`${id}-sender`} className="sm:col-span-2">
                  <input id={`${id}-sender`} inputMode="tel" value={sender} onChange={(e) => setSender(e.target.value)} placeholder={phone || '01XXXXXXXXX'} className={inputCls()} />
                </Field>
              </div>
              <p className="text-xs text-ink-500">{t.payVerifyNote}</p>
            </div>
          ) : null}
          {summary(2)}
        </div>
      ) : null}

      <div className="mt-5 flex gap-2">
        {step > 0 ? (
          <button type="button" onClick={() => { setLocal({}); setStep(step - 1); }} className="inline-flex h-12 items-center justify-center gap-1 rounded-md border border-sand-300 px-4 font-semibold text-forest-900">
            <ArrowLeft aria-hidden className="size-4" /><span className="sr-only sm:not-sr-only">{t.back}</span>
          </button>
        ) : null}
        <button type="submit" disabled={state.status === 'sending' || state.status === 'done'} className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-md bg-ember-600 font-semibold text-white transition-colors hover:bg-ember-700 disabled:opacity-70">
          {state.status === 'sending' || state.status === 'done' ? <Loader2 aria-hidden className="size-4 animate-spin" /> : step < last ? null : <CalendarCheck2 aria-hidden className="size-5" />}
          {state.status === 'sending' ? t.submitting : step < last ? t.continue : pay ? t.bookAndPay : t.bookSubmit}
          {step < last && state.status !== 'sending' ? <ArrowRight aria-hidden className="size-4" /> : null}
        </button>
      </div>
      <p className="mt-3 flex items-start gap-2 text-xs text-ink-500"><ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-forest-700" />{showPayment ? t.bookingFormNotePay : t.bookingFormNote}</p>
    </form>
  );
}
