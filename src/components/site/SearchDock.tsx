'use client';

import { DateInput } from '@/components/DateInput';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { createPortal } from 'react-dom';
import { BedDouble, CalendarDays, Compass, FileCheck2, MapPin, Minus, Plane, Plus, Search, Ship, Users, UsersRound } from 'lucide-react';
import { lp, type Locale } from '@/lib/i18n';
import { cn } from '@/lib/cn';
import { saveTrip } from '@/lib/trip-prefill';
import type { PartText } from '@/lib/site-parts';
import { LogoWalker } from './LogoWalker';

export type SearchType = 'tour' | 'event' | 'houseboat' | 'resort' | 'visa' | 'air';
export type SearchOptions = Partial<Record<Exclude<SearchType, 'air'>, string[]>>;
type Initial = { type?: string; q?: string; from?: string; date?: string; end?: string; adults?: string; children?: string };

type Props = {
  locale: Locale;
  text: PartText<'search'>;
  options: SearchOptions;
  initial?: Initial;
  floating?: boolean;
};

const TYPES: SearchType[] = ['tour', 'event', 'houseboat', 'resort', 'visa', 'air'];
const ICONS = { tour: Compass, event: UsersRound, houseboat: Ship, resort: BedDouble, visa: FileCheck2, air: Plane };

/** What was typed in one tab. Every tab keeps its own, so a place picked under Tours never shows up under Visa. */
type Values = { q: string; from: string; date: string; end: string; adults: number; children: number; infants: number };
const EMPTY: Values = { q: '', from: '', date: '', end: '', adults: 2, children: 0, infants: 0 };
const nextDay = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) + 864e5).toISOString().slice(0, 10);

const clampInt = (v: string | undefined, min: number, max: number, dflt: number) => {
  const n = parseInt(v || '', 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : dflt;
};

/**
 * Booking-first search with one tab per service. Destination, date and party size carry
 * through to the results page and on to the enquiry form, so the guest never retypes them.
 * Air tickets have no online inventory, so that tab opens a pre-filled enquiry instead.
 */
export function SearchDock({ locale, text: L, options, initial, floating = true }: Props) {
  const router = useRouter();
  const uid = useId().replace(/:/g, '');
  const id = 'sd';
  const first: SearchType = TYPES.includes(initial?.type as SearchType) ? (initial!.type as SearchType) : 'tour';
  const [type, setType] = useState<SearchType>(first);
  const [all, setAll] = useState<Record<SearchType, Values>>(() => ({
    tour: EMPTY, event: EMPTY, houseboat: EMPTY, resort: EMPTY, visa: { ...EMPTY, adults: 1 }, air: { ...EMPTY, adults: 1 },
    ...(initial ? { [first]: { q: initial.q || '', from: initial.from || '', date: initial.date || '', end: initial.end || '', adults: clampInt(initial.adults, 1, 50, first === 'visa' ? 1 : 2), children: clampInt(initial.children, 0, 20, 0), infants: 0 } } : {}),
  }));
  const { q, from, date, end, adults, children, infants } = all[type];
  const set = (v: Partial<Values>) => setAll((a) => ({ ...a, [type]: { ...a[type], ...v } }));
  // A stay needs at least one night; a tour can come back the same day.
  const minEnd = date ? (type === 'resort' ? nextDay(date) : date) : '';
  const setDate = (d: string) => set({ date: d, end: end && d && end < (type === 'resort' ? nextDay(d) : d) ? '' : end });
  const [paxOpen, setPaxOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [pending, startTransition] = useTransition();
  const [today, setToday] = useState('');
  const paxRef = useRef<HTMLDivElement>(null);

  useEffect(() => setToday(new Date().toISOString().slice(0, 10)), []);

  useEffect(() => {
    if (!paxOpen) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !paxRef.current?.contains(e.target as Node)) setPaxOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close); };
  }, [paxOpen]);

  const isVisa = type === 'visa';
  const kids = isVisa ? 0 : children;
  // Airline rule: a baby under 2 flies on an adult's lap, so never more babies than adults.
  const babies = type === 'air' ? Math.min(infants, adults) : 0;
  const num = (n: number) => (locale === 'bn' ? n.toLocaleString('bn-BD') : String(n));
  const paxText = isVisa
    ? `${num(adults)} ${adults === 1 ? L.personOne : L.person}`
    : `${num(adults)} ${adults === 1 ? L.adultOne : L.adultShort}${kids ? `, ${num(kids)} ${kids === 1 ? L.childOne : L.childShort}` : ''}${babies ? `, ${num(babies)} ${babies === 1 ? L.infantOne : L.infantShort}` : ''}`;
  const suggestions = type === 'air' ? [] : options[type] || [];

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const p = new URLSearchParams();
    if (q.trim()) p.set('q', q.trim());
    if (date) p.set('date', date);
    if (end && !isVisa) p.set('end', end);
    p.set('adults', String(adults));
    if (kids) p.set('children', String(kids));
    if (babies) p.set('infants', String(babies));
    p.set('pax', String(adults + kids));
    let url: string;
    if (type === 'air') {
      p.set('service', 'air');
      if (from.trim()) p.set('from', from.trim());
      url = `${lp(locale, '/plan-trip')}?${p.toString()}`;
    } else {
      p.set('type', type);
      url = `${lp(locale, '/search')}?${p.toString()}`;
    }
    // A visa date is when the papers go in, not a travel date: it must not land in a booking form.
    if (!isVisa) saveTrip({ date: date || undefined, end: end || undefined, adults, children: kids });
    router.prefetch(url);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setPaxOpen(false);
    setSearching(true);
    // One crossing of the logo walker, then navigate; the overlay stays up until the next page is ready.
    window.setTimeout(() => {
      startTransition(() => router.push(url));
      setSearching(false);
    }, reduced ? 0 : 1800);
  }

  const box = 'relative flex min-w-0 items-center gap-3 rounded-xl border border-sand-200 bg-white px-3.5 py-2.5 transition-colors focus-within:border-forest-600 hover:border-sand-300';
  const labelCls = 'block text-[0.7rem] font-semibold uppercase tracking-wide text-ink-500';

  return (
    <>
      <form
        role="search"
        onSubmit={submit}
        className={floating ? 'relative z-10 mx-auto w-full max-w-[72rem] px-4 sm:px-5' : ''}
      >
        <div className="rounded-2xl border border-white/60 bg-white text-left text-ink-900 shadow-[0_30px_70px_-30px_rgb(7_31_23/0.6)]">
          <div role="tablist" aria-label={L.services} className="no-scrollbar mx-3 flex gap-1.5 overflow-x-auto border-b border-sand-200 py-2.5 md:mx-4 lg:justify-center">
            {TYPES.map((k) => {
              const Icon = ICONS[k];
              const on = k === type;
              return (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  aria-controls={`${uid}-panel`}
                  onClick={() => { setType(k); setPaxOpen(false); }}
                  className={cn(
                    'flex shrink-0 items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors',
                    on ? 'bg-forest-800 text-white shadow-sm' : 'text-ink-700 hover:bg-forest-50',
                  )}
                >
                  <Icon aria-hidden className="size-4" />
                  {L.tabs[k]}
                </button>
              );
            })}
          </div>

          <div id={`${uid}-panel`} role="tabpanel" className="p-3 md:p-4">
            <div className={cn('grid grid-cols-2 gap-2.5', type === 'air' ? 'lg:grid-cols-[1fr_1fr_1fr_1fr_1fr_auto]' : isVisa ? 'lg:grid-cols-[1.6fr_1fr_1fr_auto]' : 'lg:grid-cols-[1.5fr_1fr_1fr_1.1fr_auto]')}>
              {type === 'air' ? (
                <label htmlFor={`${id}-from`} className={box}>
                  <Plane aria-hidden className="size-5 shrink-0 -rotate-45 text-forest-700" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className={labelCls}>{L.from}</span>
                    <input id={`${id}-from`} value={from} onChange={(e) => set({ from: e.target.value })} placeholder={L.fromPh} className="w-full bg-transparent text-base outline-none placeholder:text-ink-300" autoComplete="off" />
                  </span>
                </label>
              ) : null}
              <label htmlFor={`${id}-q`} className={cn(box, type !== 'air' && 'col-span-2 lg:col-span-1')}>
                <MapPin aria-hidden className="size-5 shrink-0 text-forest-700" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className={labelCls}>{L.where[type]}</span>
                  <input id={`${id}-q`} list={suggestions.length ? `${id}-list` : undefined} value={q} onChange={(e) => set({ q: e.target.value })} placeholder={L.ph[type]} className="w-full bg-transparent text-base outline-none placeholder:text-ink-300" autoComplete="off" />
                  {suggestions.length ? <datalist id={`${id}-list`}>{suggestions.map((s) => <option key={s} value={s} />)}</datalist> : null}
                </span>
              </label>
              <label htmlFor={`${id}-d`} className={box}>
                <CalendarDays aria-hidden className="size-5 shrink-0 text-forest-700 max-sm:hidden" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className={labelCls}>{L.date[type]}</span>
                  <DateInput id={`${id}-d`} min={today || undefined} value={date} onChange={setDate} lang={locale} icon={false} aria-describedby={`${id}-d-hint`} className="w-full bg-transparent text-base outline-none placeholder:text-ink-300" />
                  <span id={`${id}-d-hint`} className="sr-only">{L.anyDate}</span>
                </span>
              </label>
              {type === 'visa' ? null : (
                <label htmlFor={`${id}-end`} className={box}>
                  <CalendarDays aria-hidden className="size-5 shrink-0 text-forest-700 max-sm:hidden" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className={labelCls}>{L.end[type]}</span>
                    <DateInput id={`${id}-end`} min={minEnd || today || undefined} value={end} onChange={(v) => set({ end: v })} lang={locale} icon={false} className="w-full bg-transparent text-base outline-none placeholder:text-ink-300" />
                  </span>
                </label>
              )}
              <div ref={paxRef} className={cn('relative', !isVisa && 'col-span-2 lg:col-span-1')}>
                <button type="button" id={`${id}-p`} aria-haspopup="dialog" aria-expanded={paxOpen} onClick={() => setPaxOpen((v) => !v)} className={cn(box, 'h-full w-full text-left', paxOpen && 'border-forest-600')}>
                  <Users aria-hidden className="size-5 shrink-0 text-forest-700" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className={labelCls}>{L.pax[type]}</span>
                    <span className="truncate text-base">{paxText}</span>
                  </span>
                </button>
                {paxOpen ? (
                  <div role="dialog" data-pax-open aria-label={L.pax[type]} className="absolute right-0 top-full z-30 mt-2 w-[min(20rem,calc(100vw-2.5rem))] rounded-lg border border-sand-200 bg-white p-4 shadow-[0_20px_50px_-20px_rgb(7_31_23/0.45)]">
                    <Counter label={isVisa ? L.applicants : L.adults} hint={isVisa ? L.applicantsHint : L.adultsHint} value={adults} min={1} max={50} onChange={(n) => set({ adults: n, infants: Math.min(infants, n) })} num={num} />
                    {!isVisa ? <Counter label={L.children} hint={L.childrenHint} value={children} min={0} max={20} onChange={(n) => set({ children: n })} num={num} /> : null}
                    {type === 'air' ? <Counter label={L.infants} hint={L.infantsHint} value={babies} min={0} max={adults} onChange={(n) => set({ infants: n })} num={num} /> : null}
                    <button type="button" onClick={() => setPaxOpen(false)} className="mt-3 h-10 w-full rounded-md bg-forest-800 text-sm font-semibold text-white hover:bg-forest-900">{L.done}</button>
                  </div>
                ) : null}
              </div>
              <button type="submit" className="col-span-2 flex h-14 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-ember-600 px-6 font-semibold text-white transition-colors hover:bg-ember-700 lg:col-span-1 lg:h-auto">
                <Search aria-hidden className="size-5" />
                {type === 'air' ? L.airBtn : L.search}
              </button>
            </div>
            {type === 'air' ? <p className="mt-2.5 text-sm text-ink-500">{L.airNote}</p> : null}
          </div>
        </div>
      </form>
      {searching || pending ? createPortal(
        <SearchOverlay
          L={L}
          air={type === 'air'}
          chips={[L.tabs[type], q.trim() || (type === 'air' ? '' : L.everywhere), date ? new Date(`${date}T00:00:00`).toLocaleDateString(locale === 'bn' ? 'bn-BD' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '', paxText].filter(Boolean)}
        />,
        document.body,
      ) : null}
    </>
  );
}

function Counter({ label, hint, value, min, max, onChange, num }: { label: string; hint: string; value: number; min: number; max: number; onChange: (n: number) => void; num: (n: number) => string }) {
  const btn = 'grid size-8 place-items-center rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-35';
  return (
    <div className="flex items-center justify-between gap-4 border-b border-sand-100 py-2.5 last:border-0">
      <div>
        <p className="font-semibold text-forest-950">{label}</p>
        <p className="text-xs text-ink-500">{hint}</p>
      </div>
      <div className="flex items-center gap-3">
        <button type="button" aria-label={`${label} −`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))} className={cn(btn, 'border-sand-300 text-ink-700 hover:border-forest-700')}><Minus aria-hidden className="size-4" /></button>
        <span aria-live="polite" className="w-6 text-center font-semibold tabular-nums">{num(value)}</span>
        <button type="button" aria-label={`${label} +`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))} className={cn(btn, 'border-forest-200 text-forest-800 hover:bg-forest-50')}><Plus aria-hidden className="size-4" /></button>
      </div>
    </div>
  );
}

function SearchOverlay({ L, air, chips }: { L: PartText<'search'>; air: boolean; chips: string[] }) {
  const steps = air ? L.stepsAir : L.steps;
  const [step, setStep] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setStep((s) => Math.min(steps.length - 1, s + 1)), 620);
    return () => window.clearInterval(t);
  }, [steps.length]);
  return (
    <div role="status" aria-live="polite" className="fixed inset-0 z-[150] grid place-items-center bg-forest-950/80 p-5 backdrop-blur-sm motion-safe:animate-[vcFadeIn_.25s_ease-out_both] [opacity:0] motion-reduce:[opacity:1]">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-forest-900 to-forest-950 px-6 pb-6 pt-8 text-center text-white shadow-2xl">
        <div className="flex justify-center"><LogoWalker scale={1.45} alt={L.brand} /></div>
        <p className="mt-5 text-xl font-bold md:text-2xl">{air ? L.overlayAir : L.overlayTitle}</p>
        <ul className="mt-3 flex flex-wrap justify-center gap-1.5">
          {chips.map((c) => <li key={c} className="rounded-full bg-white/10 px-3 py-1 text-sm text-white/85">{c}</li>)}
        </ul>
        <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-white/10">
          <div className="h-full origin-left animate-[vcBar_1.8s_cubic-bezier(.4,0,.2,1)_forwards] rounded-full bg-gradient-to-r from-forest-600 via-ember-500 to-ember-600" />
        </div>
        <p className="mt-2.5 text-left text-sm text-white/70">{steps[step]}…</p>
        <ul className="mt-5 flex flex-wrap justify-center gap-x-4 gap-y-1 border-t border-white/10 pt-4 text-xs text-forest-100/80">
          {L.trust.map((x) => <li key={x} className="flex items-center gap-1.5"><span aria-hidden className="size-1.5 rounded-full bg-ember-500" />{x}</li>)}
        </ul>
      </div>
    </div>
  );
}
