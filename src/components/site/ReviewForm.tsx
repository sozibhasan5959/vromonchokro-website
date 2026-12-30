'use client';

import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2, PenLine, Send, Star, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Field, inputCls } from './fields';
import { Honeypot } from './useFormSubmit';

export type ReviewLabels = Record<'write' | 'title' | 'text' | 'name' | 'trip' | 'rating' | 'story' | 'storyPh' | 'consent' | 'send' | 'thanks' | 'needRating' | 'needStory' | 'required' | 'error' | 'tooMany' | 'close' | 'star', string>;

/** "Write a review": words and stars only, no photos. It waits in the ERP until the office approves it. */
export function ReviewButton({ l, className }: { l: ReviewLabels; className?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [rating, setRating] = useState(0);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [fail, setFail] = useState('');
  const started = useRef(0);
  useEffect(() => { started.current = Date.now(); }, []);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const bad: Record<string, string> = {};
    if (String(form.get('name') || '').trim().length < 2) bad.name = l.required;
    if (!rating) bad.rating = l.needRating;
    if (String(form.get('story') || '').trim().length < 10) bad.story = l.needStory;
    if (!form.get('consent')) bad.consent = l.required;
    setErrs(bad); setFail('');
    if (Object.keys(bad).length) return;
    form.set('kind', 'review'); form.set('rating', String(rating)); form.set('t', String(started.current));
    setState('busy');
    try {
      const res = await fetch('/api/public/memories', { method: 'POST', body: form });
      if (res.ok) { setState('done'); return; }
      setFail(res.status === 429 ? l.tooMany : l.error);
    } catch { setFail(l.error); }
    setState('idle');
  }

  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className={cn('inline-flex items-center gap-2 rounded-md bg-ember-600 px-5 py-3 font-semibold text-white hover:bg-ember-700', className)}><PenLine aria-hidden className="size-4" />{l.write}</button>
      <dialog ref={dialog} aria-label={l.title} data-testid="review-dialog" onClick={(e) => { if (e.target === e.currentTarget) dialog.current?.close(); }}
        className="m-auto w-[min(34rem,calc(100vw-2rem))] rounded-3xl bg-white p-0 text-left text-ink-900 shadow-2xl backdrop:bg-forest-950/60">
        <div className="p-6 sm:p-8">
          <div className="flex items-start justify-between gap-4">
            <div><p className="font-display text-2xl font-bold text-forest-950">{l.title}</p>{state === 'done' ? null : <p className="mt-1 text-sm text-ink-500">{l.text}</p>}</div>
            <button type="button" onClick={() => dialog.current?.close()} aria-label={l.close} className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-sand-100"><X aria-hidden className="size-5" /></button>
          </div>
          {state === 'done' ? (
            <div role="status" data-testid="review-thanks" className="mt-6 flex flex-col items-center gap-3 rounded-2xl bg-forest-50 p-8 text-center"><CheckCircle2 aria-hidden className="size-12 text-forest-700" /><p className="text-lg font-semibold text-forest-950">{l.thanks}</p></div>
          ) : (
            <form onSubmit={submit} noValidate className="mt-5 grid gap-4">
              <Honeypot />
              <fieldset>
                <legend className="text-sm font-semibold text-ink-700">{l.rating}</legend>
                <div className="mt-1 flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <label key={n} className="cursor-pointer rounded p-0.5 has-focus-visible:outline-2 has-focus-visible:outline-forest-600">
                      <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} className="sr-only" aria-label={l.star.replace('{n}', String(n))} />
                      <Star aria-hidden className={cn('size-8 transition-colors', n <= rating ? 'fill-ember-500 text-ember-500' : 'text-sand-300')} />
                    </label>
                  ))}
                </div>
                {errs.rating ? <p className="mt-1 text-sm text-ember-700">{errs.rating}</p> : null}
              </fieldset>
              <Field label={l.story} htmlFor="rv-story" error={errs.story}><textarea id="rv-story" name="story" rows={4} maxLength={1500} placeholder={l.storyPh} className={inputCls(errs.story)} /></Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={l.name} htmlFor="rv-name" error={errs.name}><input id="rv-name" name="name" autoComplete="name" maxLength={120} className={inputCls(errs.name)} /></Field>
                <Field label={l.trip} htmlFor="rv-trip"><input id="rv-trip" name="trip" maxLength={160} className={inputCls()} /></Field>
              </div>
              <label className={cn('flex items-start gap-2.5 text-sm text-ink-700', errs.consent && 'text-ember-700')}><input type="checkbox" name="consent" value="1" className="mt-0.5 size-4 accent-forest-700" />{l.consent}</label>
              {fail ? <p role="alert" className="rounded-md bg-ember-50 px-4 py-3 text-sm text-ember-700">{fail}</p> : null}
              <button disabled={state === 'busy'} className="inline-flex h-12 items-center justify-center gap-2 rounded-md bg-ember-600 px-6 font-semibold text-white hover:bg-ember-700 disabled:opacity-70">{state === 'busy' ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Send aria-hidden className="size-4" />}{l.send}</button>
            </form>
          )}
        </div>
      </dialog>
    </>
  );
}
