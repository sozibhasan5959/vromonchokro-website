'use client';

import { useMemo, useState } from 'react';
import { CalendarCheck2, Loader2, ShieldCheck } from 'lucide-react';
import { Field, inputCls } from './fields';
import { Honeypot, useFormSubmit } from './useFormSubmit';
import { formatMoney, type Locale } from '@/lib/i18n';
import type { Dict } from '@/lib/dictionary';

export type BookOption = { key: string; type: string; title: string; price: number | null; currency: string };
export type PayOption = { code: string; title: string };

type Props = {
  locale: Locale;
  t: Dict;
  options?: BookOption[];
  fixed?: BookOption;
  methods: PayOption[];
  idPrefix?: string;
  defaults?: { item?: string; date?: string; adults?: string; children?: string; destination?: string };
  showRooms?: boolean;
};

export function BookingForm({ locale, t, options = [], fixed, methods, idPrefix = 'bk', defaults, showRooms }: Props) {
  const id = idPrefix;
  const { state, submit } = useFormSubmit('/api/public/booking');
  const [item, setItem] = useState(fixed?.key || defaults?.item || '');
  const [adults, setAdults] = useState(Number(defaults?.adults) || 2);
  const [checkIn, setCheckIn] = useState(defaults?.date || '');
  const today = new Date().toISOString().slice(0, 10);
  const selected = fixed || options.find((o) => o.key === item);
  const isProperty = selected ? ['resort', 'houseboat'].includes(selected.type) : !!showRooms;
  const estimate = selected?.price ? selected.price * Math.max(1, adults) : null;
  const err = (k: string) => {
    const code = state.fields?.[k];
    if (!code) return undefined;
    return (t as Record<string, string>)[code] || t.required;
  };
  const groups = useMemo(() => {
    const label: Record<string, string> = { tour: t.groupTours, event: t.groupEvents, resort: t.groupResorts, houseboat: t.groupHouseboats };
    const out: { label: string; items: BookOption[] }[] = [];
    for (const type of ['tour', 'event', 'resort', 'houseboat']) {
      const items = options.filter((o) => o.type === type);
      if (items.length) out.push({ label: label[type], items });
    }
    return out;
  }, [options, t]);

  return (
    <form
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        const data = await submit(e.currentTarget, { locale, item: item && item !== '__other' ? item : undefined });
        if (data?.url) window.location.assign(String(data.url));
      }}
      className="relative grid gap-4"
      data-testid="booking-form"
    >
      <Honeypot />
      {state.status === 'error' ? (
        <p role="alert" className="rounded-md bg-ember-50 px-4 py-3 text-sm text-ember-700">
          {state.error === 'tooMany' ? t.tooMany : state.error === 'formError' ? t.formError : t.serverError}
        </p>
      ) : null}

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
          <input id={`${id}-dest`} name="destination" defaultValue={defaults?.destination} className={inputCls(err('destination'))} />
        </Field>
      ) : null}

      <Field label={t.name} htmlFor={`${id}-name`} error={err('name')}>
        <input id={`${id}-name`} name="name" required autoComplete="name" className={inputCls(err('name'))} aria-invalid={!!err('name')} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t.mobile} htmlFor={`${id}-phone`} error={err('phone')}>
          <input id={`${id}-phone`} name="phone" type="tel" inputMode="tel" required autoComplete="tel" placeholder="01XXXXXXXXX" className={inputCls(err('phone'))} aria-invalid={!!err('phone')} />
        </Field>
        <Field label={t.emailOptional} htmlFor={`${id}-email`} error={err('email')}>
          <input id={`${id}-email`} name="email" type="email" autoComplete="email" className={inputCls(err('email'))} aria-invalid={!!err('email')} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t.bkCheckIn} htmlFor={`${id}-in`} error={err('check_in')}>
          <input id={`${id}-in`} name="check_in" type="date" min={today} value={checkIn} onChange={(e) => setCheckIn(e.target.value)} className={inputCls(err('check_in'))} aria-invalid={!!err('check_in')} />
        </Field>
        <Field label={t.bkCheckOut} htmlFor={`${id}-out`} error={err('check_out')}>
          <input id={`${id}-out`} name="check_out" type="date" min={checkIn || today} className={inputCls(err('check_out'))} aria-invalid={!!err('check_out')} />
        </Field>
      </div>
      <div className={isProperty ? 'grid grid-cols-3 gap-3' : 'grid grid-cols-2 gap-3'}>
        <Field label={t.adults} htmlFor={`${id}-adults`} error={err('adults')}>
          <input id={`${id}-adults`} name="adults" type="number" min={1} max={500} value={adults} onChange={(e) => setAdults(Number(e.target.value) || 1)} className={inputCls(err('adults'))} />
        </Field>
        <Field label={t.children} htmlFor={`${id}-children`} error={err('children')}>
          <input id={`${id}-children`} name="children" type="number" min={0} max={500} defaultValue={defaults?.children || 0} className={inputCls(err('children'))} />
        </Field>
        {isProperty ? (
          <Field label={t.bkRooms} htmlFor={`${id}-rooms`} error={err('rooms')}>
            <input id={`${id}-rooms`} name="rooms" type="number" min={1} max={200} className={inputCls(err('rooms'))} />
          </Field>
        ) : null}
      </div>
      {methods.length ? (
        <Field label={t.preferredPayment} htmlFor={`${id}-pay`}>
          <select id={`${id}-pay`} name="preferred_payment" className={inputCls()} defaultValue="">
            <option value="">{t.decideLater}</option>
            {methods.map((m) => <option key={m.code} value={m.code}>{m.title}</option>)}
          </select>
        </Field>
      ) : null}
      <Field label={t.messageOptional} htmlFor={`${id}-msg`}>
        <textarea id={`${id}-msg`} name="message" rows={2} className={inputCls()} />
      </Field>

      {estimate ? (
        <div className="flex items-end justify-between rounded-lg bg-forest-50 px-4 py-3">
          <div><p className="text-sm font-semibold text-forest-900">{t.estimatedTotal}</p><p className="text-xs text-ink-500">{t.estimateNote}</p></div>
          <p className="font-display text-xl font-bold text-forest-900" data-testid="booking-estimate">{formatMoney(estimate, selected!.currency, locale)}</p>
        </div>
      ) : null}

      <button type="submit" disabled={state.status === 'sending' || state.status === 'done'} className="inline-flex h-12 items-center justify-center gap-2 rounded-md bg-ember-600 font-semibold text-white transition-colors hover:bg-ember-700 disabled:opacity-70">
        {state.status === 'sending' || state.status === 'done' ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <CalendarCheck2 aria-hidden className="size-5" />}
        {state.status === 'sending' ? t.submitting : t.bookSubmit}
      </button>
      <p className="flex items-start gap-2 text-xs text-ink-500"><ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-forest-700" />{t.bookingFormNote}</p>
    </form>
  );
}
