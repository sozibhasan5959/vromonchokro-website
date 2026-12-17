'use client';

import { useState } from 'react';
import { CheckCircle2, ChevronDown, HelpCircle, MessageCircle } from 'lucide-react';
import { Field, inputCls } from './fields';
import { Honeypot, useFormSubmit } from './useFormSubmit';
import type { Dict } from '@/lib/dictionary';
import type { Locale } from '@/lib/i18n';

type T = Pick<Dict, 'askQuestion' | 'askQuestionText' | 'yourQuestion' | 'sendQuestion' | 'questionSent' | 'questionNext' | 'name' | 'mobileWa' | 'submitting'
  | 'formError' | 'serverError' | 'tooMany' | 'required' | 'invalidPhone' | 'enquiryRef' | 'enquireWhatsapp' | 'whatsapp'>;

/**
 * "Ask a question" next to a package: name, phone / WhatsApp and the question. It lands in ERP > Enquiries,
 * already assigned to a team member, who answers on the guest's number.
 */
export function QuestionForm({ locale, t, itemType, itemSlug, itemTitle, whatsapp }: {
  locale: Locale; t: T; itemType: 'tour' | 'event' | 'visa' | 'resort' | 'houseboat'; itemSlug: string; itemTitle: string; whatsapp: string;
}) {
  const [open, setOpen] = useState(false);
  const { state, submit } = useFormSubmit('/api/public/enquiry');
  const err = (k: string) => { const c = state.fields?.[k]; return c ? (t as Record<string, string>)[c] || t.required : undefined; };
  const wa = `https://wa.me/${whatsapp}?text=${encodeURIComponent(`${itemTitle}\n`)}`;
  return (
    <div className="mt-6 rounded-xl bg-gradient-to-br from-sand-100 to-white p-4 ring-1 ring-sand-200" data-testid="question-box">
      <p className="flex items-center gap-2 font-semibold text-forest-950"><HelpCircle aria-hidden className="size-5 text-ember-600" />{t.askQuestion}</p>
      <p className="mt-1 text-sm text-ink-600">{t.askQuestionText}</p>
      {state.status === 'done' ? (
        <div role="status" className="mt-3 rounded-lg bg-forest-50 p-4">
          <p className="flex items-center gap-2 font-bold text-forest-900"><CheckCircle2 aria-hidden className="size-5" />{t.questionSent}</p>
          <p className="mt-1 text-sm text-ink-700">{t.questionNext}</p>
          <p className="mt-2 text-xs text-ink-500">{t.enquiryRef} <b className="font-mono text-forest-900" data-testid="question-reference">{String(state.data?.reference || '')}</b></p>
        </div>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls="question-panel"
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-md border-2 border-forest-800 text-sm font-semibold text-forest-900 hover:bg-forest-50">
              {t.askQuestion}<ChevronDown aria-hidden className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
            <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center justify-center gap-1.5 rounded-md bg-[#1fa855] text-sm font-semibold text-white hover:bg-[#178a45]">
              <MessageCircle aria-hidden className="size-4" />{t.whatsapp}
            </a>
          </div>
          <form id="question-panel" hidden={!open} noValidate className="relative mt-4 grid gap-3"
            onSubmit={(e) => { e.preventDefault(); submit(e.currentTarget, { kind: 'question', item_type: itemType, item_slug: itemSlug, locale, adults: 1 }); }}>
            <Honeypot />
            {state.status === 'error' ? <p role="alert" className="rounded-md bg-ember-50 px-3 py-2 text-sm text-ember-700">{state.error === 'tooMany' ? t.tooMany : state.error === 'formError' ? t.formError : t.serverError}</p> : null}
            <Field label={t.yourQuestion} htmlFor="q-msg" error={err('message')}>
              <textarea id="q-msg" name="message" rows={3} required className={inputCls(err('message'))} aria-invalid={!!err('message')} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t.name} htmlFor="q-name" error={err('name')}><input id="q-name" name="name" required autoComplete="name" className={inputCls(err('name'))} /></Field>
              <Field label={t.mobileWa} htmlFor="q-phone" error={err('phone')}><input id="q-phone" name="phone" type="tel" inputMode="tel" required autoComplete="tel" placeholder="01XXXXXXXXX" className={inputCls(err('phone'))} /></Field>
            </div>
            <button type="submit" disabled={state.status === 'sending'} className="h-11 rounded-md bg-forest-800 font-semibold text-white hover:bg-forest-900 disabled:opacity-70">
              {state.status === 'sending' ? t.submitting : t.sendQuestion}
            </button>
          </form>
        </>
      )}
    </div>
  );
}
