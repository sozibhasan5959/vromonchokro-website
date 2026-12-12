'use client';


import { Honeypot, useFormSubmit } from './useFormSubmit';

export function NewsletterForm({ t, tone = 'dark' }: { t: { yourEmail: string; subscribe: string; subscribed: string; invalidEmail: string; serverError: string; tooMany: string; submitting: string }; tone?: 'dark' | 'light' }) {
  const id = 'nl';
  const { state, submit } = useFormSubmit('/api/public/newsletter');
  if (state.status === 'done') return <p role="status" className={tone === 'dark' ? 'text-lg text-white' : 'text-lg text-forest-900'}>{t.subscribed}</p>;
  const error = state.status === 'error' ? (state.fields?.email ? t.invalidEmail : state.error === 'tooMany' ? t.tooMany : t.serverError) : null;
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); submit(e.currentTarget, { source: 'home' }); }} className="relative w-full max-w-md">
      <Honeypot />
      <label htmlFor={`${id}-email`} className="sr-only">{t.yourEmail}</label>
      <div className="flex gap-2">
        <input id={`${id}-email`} name="email" type="email" required autoComplete="email" placeholder={t.yourEmail} aria-invalid={!!error} aria-describedby={error ? `${id}-err` : undefined}
          className="h-12 min-w-0 flex-1 rounded-md border border-white/20 bg-white px-4 text-ink-900 outline-none focus:ring-2 focus:ring-ember-500" />
        <button type="submit" disabled={state.status === 'sending'} className="h-12 shrink-0 rounded-md bg-ember-600 px-5 font-semibold text-white hover:bg-ember-700 disabled:opacity-70">{state.status === 'sending' ? t.submitting : t.subscribe}</button>
      </div>
      {error ? <p id={`${id}-err`} role="alert" className={tone === 'dark' ? 'mt-2 text-sm text-ember-50' : 'mt-2 text-sm text-ember-700'}>{error}</p> : null}
    </form>
  );
}
