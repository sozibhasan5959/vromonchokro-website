'use client';


import { DateInput } from '@/components/DateInput';
import { CheckCircle2, MessageCircle } from 'lucide-react';
import { Field, inputCls } from './fields';
import { Honeypot, useFormSubmit } from './useFormSubmit';
import type { Dict } from '@/lib/dictionary';
import type { Locale } from '@/lib/i18n';

type Props = {
  locale: Locale;
  t: Pick<Dict, 'name' | 'mobile' | 'mobileWa' | 'emailOptional' | 'travelDate' | 'adults' | 'children' | 'infants' | 'messageOptional' | 'sendEnquiry' | 'submitting' | 'enquirySent' | 'enquiryRef' | 'enquiryNext' | 'enquiryNote' | 'formError' | 'serverError' | 'tooMany' | 'required' | 'invalidPhone' | 'invalidEmail' | 'enquireWhatsapp' | 'destination'>;
  kind?: 'booking' | 'custom' | 'visa' | 'property' | 'general';
  itemType?: 'tour' | 'event' | 'visa' | 'resort' | 'houseboat' | 'destination';
  itemSlug?: string;
  itemTitle?: string;
  whatsapp: string;
  showDestination?: boolean;
  showTravelDetails?: boolean;
  /** Air tickets: babies under 2 have their own fare. */
  showInfants?: boolean;
  defaults?: { date?: string; pax?: string; children?: string; infants?: string; destination?: string; message?: string };
  idPrefix?: string;
};

export function EnquiryForm({ idPrefix = 'enq', locale, t, kind = 'booking', itemType, itemSlug, itemTitle, whatsapp, showDestination, showTravelDetails = true, showInfants, defaults }: Props) {
  const id = idPrefix;
  const { state, submit } = useFormSubmit('/api/public/enquiry');
  const err = (k: string) => {
    const code = state.fields?.[k];
    if (!code) return undefined;
    return (t as Record<string, string>)[code] || t.required;
  };
  const today = new Date().toISOString().slice(0, 10);

  if (state.status === 'done') {
    const ref = String(state.data?.reference || '');
    const waText = encodeURIComponent(`${itemTitle ? `${itemTitle}\n` : ''}Ref: ${ref}`);
    return (
      <div role="status" className="rounded-[var(--radius-card)] bg-forest-50 p-6">
        <CheckCircle2 aria-hidden className="size-8 text-forest-700" />
        <h3 className="mt-3 text-xl font-bold text-forest-950">{t.enquirySent}</h3>
        <p className="mt-3 text-sm text-ink-500">{t.enquiryRef}</p>
        <p className="font-display text-2xl font-bold tracking-wide text-forest-900" data-testid="enquiry-reference">{ref}</p>
        <p className="mt-3 text-ink-700">{t.enquiryNext}</p>
        <a href={`https://wa.me/${whatsapp}?text=${waText}`} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-2 rounded-md bg-[#1fa855] px-4 py-2.5 font-semibold text-white">
          <MessageCircle aria-hidden className="size-4" />{t.enquireWhatsapp}
        </a>
        <p className="mt-4 text-sm text-ink-500">{t.enquiryNote}</p>
      </div>
    );
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit(e.currentTarget, { kind, item_type: itemType, item_slug: itemSlug, locale });
      }}
      className="relative grid gap-4"
    >
      <Honeypot />
      {state.status === 'error' ? (
        <p role="alert" className="rounded-md bg-ember-50 px-4 py-3 text-sm text-ember-700">
          {state.error === 'tooMany' ? t.tooMany : state.error === 'formError' ? t.formError : t.serverError}
        </p>
      ) : null}
      <Field label={t.name} htmlFor={`${id}-name`} error={err('name')}>
        <input id={`${id}-name`} name="name" required autoComplete="name" className={inputCls(err('name'))} aria-invalid={!!err('name')} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t.mobileWa} htmlFor={`${id}-phone`} error={err('phone')}>
          <input id={`${id}-phone`} name="phone" type="tel" inputMode="tel" required autoComplete="tel" placeholder="01XXXXXXXXX" className={inputCls(err('phone'))} aria-invalid={!!err('phone')} />
        </Field>
        <Field label={t.emailOptional} htmlFor={`${id}-email`} error={err('email')}>
          <input id={`${id}-email`} name="email" type="email" autoComplete="email" className={inputCls(err('email'))} aria-invalid={!!err('email')} />
        </Field>
      </div>
      {showDestination ? (
        <Field label={t.destination} htmlFor={`${id}-dest`} error={err('destination')}>
          <input id={`${id}-dest`} name="destination" defaultValue={defaults?.destination} className={inputCls(err('destination'))} />
        </Field>
      ) : null}
      {showTravelDetails ? (
        <div className={`grid grid-cols-2 gap-4 ${showInfants ? 'sm:grid-cols-3' : 'sm:grid-cols-[1.4fr_1fr_1fr]'}`}>
          <Field label={t.travelDate} htmlFor={`${id}-date`} error={err('travel_date')} className={showInfants ? 'col-span-2 sm:col-span-3' : 'col-span-2 sm:col-span-1'}>
            <DateInput id={`${id}-date`} name="travel_date" min={today} defaultValue={defaults?.date} lang={locale} className={inputCls(err('travel_date'))} />
          </Field>
          <Field label={t.adults} htmlFor={`${id}-adults`} error={err('adults')}>
            <input id={`${id}-adults`} name="adults" type="number" min={1} max={500} defaultValue={defaults?.pax || 2} className={inputCls(err('adults'))} />
          </Field>
          <Field label={t.children} htmlFor={`${id}-children`} error={err('children')}>
            <input id={`${id}-children`} name="children" type="number" min={0} max={500} defaultValue={defaults?.children || 0} className={inputCls(err('children'))} />
          </Field>
          {showInfants ? (
            <Field label={t.infants} htmlFor={`${id}-infants`} error={err('infants')} className="col-span-2 sm:col-span-1">
              <input id={`${id}-infants`} name="infants" type="number" min={0} max={50} defaultValue={defaults?.infants || 0} className={inputCls(err('infants'))} aria-invalid={!!err('infants')} />
            </Field>
          ) : null}
        </div>
      ) : null}
      <Field label={t.messageOptional} htmlFor={`${id}-msg`} error={err('message')}>
        <textarea id={`${id}-msg`} name="message" rows={3} defaultValue={defaults?.message} className={inputCls(err('message'))} />
      </Field>
      <button type="submit" disabled={state.status === 'sending'} className="h-12 rounded-md bg-ember-600 font-semibold text-white transition-colors hover:bg-ember-700 disabled:opacity-70">
        {state.status === 'sending' ? t.submitting : t.sendEnquiry}
      </button>
      <p className="text-xs text-ink-500">{t.enquiryNote}</p>
    </form>
  );
}
