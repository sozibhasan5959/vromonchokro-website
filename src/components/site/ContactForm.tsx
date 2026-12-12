'use client';


import { CheckCircle2 } from 'lucide-react';
import { Field, inputCls } from './fields';
import { Honeypot, useFormSubmit } from './useFormSubmit';

type Labels = { name: string; emailOptional: string; mobile: string; subject: string; message: string; sendMessage: string; submitting: string; contactSent: string; formError: string; serverError: string; tooMany: string; required: string; invalidEmail: string };

export function ContactForm({ t }: { t: Labels }) {
  const id = 'contact';
  const { state, submit } = useFormSubmit('/api/public/contact');
  const err = (k: string) => (state.fields?.[k] ? (t as Record<string, string>)[state.fields[k]] || t.required : undefined);
  if (state.status === 'done')
    return (
      <div role="status" className="flex items-start gap-3 rounded-[var(--radius-card)] bg-forest-50 p-6 text-forest-900">
        <CheckCircle2 aria-hidden className="mt-0.5 size-6 shrink-0" />
        <p className="text-lg">{t.contactSent}</p>
      </div>
    );
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); submit(e.currentTarget); }} className="relative grid gap-4">
      <Honeypot />
      {state.status === 'error' ? <p role="alert" className="rounded-md bg-ember-50 px-4 py-3 text-sm text-ember-700">{state.error === 'tooMany' ? t.tooMany : state.error === 'formError' ? t.formError : t.serverError}</p> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t.name} htmlFor={`${id}-n`} error={err('name')}><input id={`${id}-n`} name="name" autoComplete="name" required className={inputCls(err('name'))} /></Field>
        <Field label={t.mobile} htmlFor={`${id}-p`}><input id={`${id}-p`} name="phone" type="tel" autoComplete="tel" className={inputCls()} /></Field>
      </div>
      <Field label={t.emailOptional} htmlFor={`${id}-e`} error={err('email')}><input id={`${id}-e`} name="email" type="email" autoComplete="email" className={inputCls(err('email'))} /></Field>
      <Field label={t.subject} htmlFor={`${id}-s`}><input id={`${id}-s`} name="subject" className={inputCls()} /></Field>
      <Field label={t.message} htmlFor={`${id}-m`} error={err('message')}><textarea id={`${id}-m`} name="message" rows={5} required className={inputCls(err('message'))} /></Field>
      <button type="submit" disabled={state.status === 'sending'} className="h-12 rounded-md bg-forest-800 font-semibold text-white hover:bg-forest-900 disabled:opacity-70">{state.status === 'sending' ? t.submitting : t.sendMessage}</button>
    </form>
  );
}
