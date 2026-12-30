'use client';

import { useState, type FormEvent } from 'react';
import { CalendarDays, Loader2, Route, Search, Ticket, Users } from 'lucide-react';
import { inputCls } from '@/components/site/fields';
import { TripPaper, type TripBusiness } from '@/components/site/TripPaper';
import { cn } from '@/lib/cn';
import { dmy } from '@/lib/dates';
import type { Dict } from '@/lib/dictionary';
import { digits } from '@/lib/i18n';
import type { TrackHit, TrackResult } from '@/lib/server/track';
import type { PartText } from '@/lib/site-parts';
import { PdfButton } from './PdfButton';

const TONE = { ok: 'bg-forest-100 text-forest-900', wait: 'bg-amber-100 text-amber-900', off: 'bg-ink-100 text-ink-700' };

function Hit({ h, t, locale }: { h: TrackHit; t: Dict; locale: 'bn' | 'en' }) {
  const word = (k: string) => (t as Record<string, string>)[k] || k;
  const Icon = h.kind === 'plan' ? Route : Ticket;
  return (
    <li className="rounded-2xl border border-sand-200 bg-white p-5" data-testid="track-hit">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="flex items-center gap-2 text-sm text-ink-500"><Icon aria-hidden className="size-4 text-ember-600" />{h.kind === 'booking' ? t.tkBooking : h.kind === 'plan' ? t.tkPlan : t.tkEnquiry} <span className="font-semibold tabular-nums text-ink-900">{h.ref}</span></p>
        <span className={cn('rounded-full px-3 py-1 text-sm font-bold', TONE[h.tone])} data-testid="track-status">{word(h.status)}</span>
      </div>
      {h.title ? <p className="mt-2 text-xl font-bold leading-snug text-forest-950">{h.title}</p> : null}
      <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-ink-700">
        <span>{h.name}</span>
        <span className="inline-flex items-center gap-1.5"><CalendarDays aria-hidden className="size-4 text-ink-500" />{h.from ? `${digits(dmy(h.from), locale)}${h.to && h.to !== h.from ? ` – ${digits(dmy(h.to), locale)}` : ''}` : t.notSet}</span>
        <span className="inline-flex items-center gap-1.5"><Users aria-hidden className="size-4 text-ink-500" />{digits(h.people, locale)}</span>
      </p>
      {h.payment ? <p className="mt-3 border-t border-sand-200 pt-3 text-ink-700">{t.tkPayment}: <b className="font-semibold text-forest-950">{word(h.payment)}</b></p> : null}
    </li>
  );
}

/** One box: booking number, plan ID or phone. Shows where things stand; the other number opens the whole booking. */
export function TrackForm({ t, locale, plan, choices, business }: { t: Dict; locale: 'bn' | 'en'; plan: PartText<'plan'>; choices: PartText<'choice'>; business: TripBusiness }) {
  const [q, setQ] = useState('');
  const [second, setSecond] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<TrackResult | null>(null);

  async function go(e: FormEvent, both: boolean) {
    e.preventDefault(); setBusy(true); setErr('');
    if (!both) { setRes(null); setSecond(''); }
    try {
      const r = await fetch('/api/public/booking/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q, second: both ? second : undefined, locale }) });
      const data = await r.json().catch(() => ({}));
      if (r.ok) { if (data.url) { window.location.assign(data.url); return; } setRes(data); }
      else setErr(r.status === 429 ? t.tooMany : r.status === 404 ? (both ? t.tkNoMatch : t.trackNotFound) : r.status === 422 ? t.tkBad : t.serverError);
    } catch { setErr(t.serverError); }
    setBusy(false);
  }
  const button = 'inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-full px-7 font-bold text-white disabled:opacity-60';
  // An enquiry has no page of its own, and a plan opened by its ID is already complete.
  const more = res && !res.plan && res.hits.some((h) => h.kind !== 'enquiry');
  return (
    <div>
      <form onSubmit={(e) => void go(e, false)} data-testid="track-form">
        <label htmlFor="tr-q" className="mb-2 block font-semibold text-forest-950">{t.tkId}</label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input id="tr-q" value={q} required maxLength={40} autoComplete="off" autoCapitalize="characters" aria-describedby="tr-hint" onChange={(e) => setQ(e.target.value)} className={cn(inputCls(), 'h-12 text-lg font-semibold')} />
          <button disabled={busy} className={cn(button, 'bg-ember-600 hover:bg-ember-700')}>{busy ? <Loader2 aria-hidden className="size-5 animate-spin" /> : <Search aria-hidden className="size-5" />}{t.find}</button>
        </div>
        <p id="tr-hint" className="mt-2 text-sm text-ink-500">{t.tkHint}</p>
      </form>
      <div aria-live="polite">
        {err ? <p role="alert" className="mt-5 rounded-xl bg-ember-50 px-4 py-3 font-semibold text-ember-700" data-testid="track-error">{err}</p> : null}
        {res ? (
          <section className="mt-8">
            <h2 className="mb-3 text-lg font-bold text-forest-950">{t.tkFound}</h2>
            <ul className="space-y-3">{res.hits.map((h, i) => <Hit key={i} h={h} t={t} locale={locale} />)}</ul>
            {res.plan ? (
              <div className="mt-4">
                <PdfButton label={plan.pdf} busyLabel={plan.pdfBusy} errorText={plan.pdfFail} selector=".trip-paper" fileName={`VromonChokro-${res.plan.reference}.pdf`} className={cn(button, 'w-full bg-forest-900 hover:bg-forest-800 sm:w-auto')} />
                <TripPaper plan={res.plan} text={plan.paper} choices={choices} business={business} locale={locale} />
              </div>
            ) : null}
            {more ? (
              <form onSubmit={(e) => void go(e, true)} className="mt-4 rounded-2xl bg-sand-100 p-5" data-testid="track-open">
                <label htmlFor="tr-second" className="mb-2 block font-semibold text-forest-950">{res.by === 'phone' ? t.tkOpenId : t.tkOpenPhone}</label>
                <div className="flex flex-col gap-3 sm:flex-row">
                  <input id="tr-second" value={second} required maxLength={40} autoComplete="off" onChange={(e) => setSecond(e.target.value)} className={cn(inputCls(), 'h-12')} />
                  <button disabled={busy} className={cn(button, 'bg-forest-900 hover:bg-forest-800')}>{t.tkOpen}</button>
                </div>
              </form>
            ) : null}
          </section>
        ) : null}
      </div>
    </div>
  );
}
