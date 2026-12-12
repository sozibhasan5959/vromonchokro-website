'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { createPortal } from 'react-dom';
import { BedDouble, CalendarDays, Compass, FileCheck2, MapPin, Minus, Plane, Plus, Search, Ship, Users, UsersRound } from 'lucide-react';
import { lp, type Locale } from '@/lib/i18n';
import { cn } from '@/lib/cn';
import { LogoWalker } from './LogoWalker';

export type SearchType = 'tour' | 'event' | 'houseboat' | 'resort' | 'visa' | 'air';
export type SearchOptions = Partial<Record<Exclude<SearchType, 'air'>, string[]>>;
type Initial = { type?: string; q?: string; from?: string; date?: string; adults?: string; children?: string };

type Props = {
  locale: Locale;
  options: SearchOptions;
  initial?: Initial;
  floating?: boolean;
};

const TYPES: SearchType[] = ['tour', 'event', 'houseboat', 'resort', 'visa', 'air'];
const ICONS = { tour: Compass, event: UsersRound, houseboat: Ship, resort: BedDouble, visa: FileCheck2, air: Plane };

const TEXT = {
  bn: {
    tabs: { tour: 'ট্যুর প্যাকেজ', event: 'গ্রুপ ট্যুর', houseboat: 'হাউসবোট', resort: 'রিসোর্ট', visa: 'ভিসা প্রসেসিং', air: 'এয়ার টিকেট' },
    where: { tour: 'গন্তব্য', event: 'কোথায় যাবেন', houseboat: 'হাওর / হাউসবোট', resort: 'এলাকা / রিসোর্ট', visa: 'কোন দেশের ভিসা', air: 'কোথায় যাবেন' },
    ph: { tour: 'সাজেক, সুন্দরবন, শ্রীমঙ্গল…', event: 'নেপাল, কক্সবাজার, সাজেক…', houseboat: 'টাঙ্গুয়ার হাওর…', resort: 'কক্সবাজার, সাজেক…', visa: 'থাইল্যান্ড, মালয়েশিয়া…', air: 'কক্সবাজার, ব্যাংকক…' },
    date: { tour: 'যাত্রার তারিখ', event: 'যাত্রার তারিখ', houseboat: 'যাত্রার তারিখ', resort: 'চেক-ইন', visa: 'সম্ভাব্য যাত্রার তারিখ', air: 'যাত্রার তারিখ' },
    pax: { tour: 'ভ্রমণকারী', event: 'ভ্রমণকারী', houseboat: 'অতিথি', resort: 'অতিথি', visa: 'আবেদনকারী', air: 'যাত্রী' },
    from: 'কোথা থেকে', fromPh: 'ঢাকা',
    anyDate: 'যেকোনো দিন',
    adults: 'প্রাপ্তবয়স্ক', adultsHint: '১২ বছর বা তার বেশি', children: 'শিশু', childrenHint: '২ থেকে ১১ বছর', applicants: 'আবেদনকারী', applicantsHint: 'যতজনের ভিসা লাগবে',
    done: 'ঠিক আছে', person: 'জন', adultShort: 'প্রাপ্তবয়স্ক', childShort: 'শিশু',
    search: 'খুঁজুন', airBtn: 'দাম জানতে চাই',
    airNote: 'এয়ার টিকেট অনলাইনে বিক্রি হয় না। অনুরোধ পাঠালে আমাদের টিম দাম ও সময় জানিয়ে যোগাযোগ করবে।',
    services: 'সেবা বেছে নিন',
    overlayTitle: 'আপনার জন্য সেরা অপশন খোঁজা হচ্ছে', overlayAir: 'আপনার টিকেট অনুরোধ সাজানো হচ্ছে',
    steps: ['গন্তব্য মেলানো হচ্ছে', 'তারিখ আর যাত্রীর তথ্য যোগ হচ্ছে', 'ফলাফল সাজানো হচ্ছে'],
    stepsAir: ['রুট লেখা হচ্ছে', 'তারিখ আর যাত্রীর তথ্য যোগ হচ্ছে', 'অনুরোধ ফর্ম খোলা হচ্ছে'],
    trust: ['নিজস্ব ট্যুর হোস্ট', 'মতিঝিলে অফিস', 'WhatsApp-এ সরাসরি কথা'],
    everywhere: 'সব গন্তব্য', brand: 'ভ্রমণচক্র',
  },
  en: {
    tabs: { tour: 'Tour packages', event: 'Group tours', houseboat: 'Houseboats', resort: 'Resorts', visa: 'Visa processing', air: 'Air tickets' },
    where: { tour: 'Destination', event: 'Where to', houseboat: 'Haor / houseboat', resort: 'Area / resort', visa: 'Visa for', air: 'Flying to' },
    ph: { tour: 'Sajek, Sundarbans, Sreemangal…', event: 'Nepal, Cox’s Bazar, Sajek…', houseboat: 'Tanguar Haor…', resort: 'Cox’s Bazar, Sajek…', visa: 'Thailand, Malaysia…', air: 'Cox’s Bazar, Bangkok…' },
    date: { tour: 'Travel date', event: 'Travel date', houseboat: 'Travel date', resort: 'Check-in', visa: 'Planned travel date', air: 'Travel date' },
    pax: { tour: 'Travellers', event: 'Travellers', houseboat: 'Guests', resort: 'Guests', visa: 'Applicants', air: 'Passengers' },
    from: 'Flying from', fromPh: 'Dhaka',
    anyDate: 'Any date',
    adults: 'Adults', adultsHint: '12 years and above', children: 'Children', childrenHint: '2 to 11 years', applicants: 'Applicants', applicantsHint: 'People who need a visa',
    done: 'Done', person: '', adultShort: 'adults', childShort: 'children',
    search: 'Search', airBtn: 'Request a fare',
    airNote: 'Air tickets are not sold online. Send a request and our team will call you with fares and timings.',
    services: 'Choose a service',
    overlayTitle: 'Finding the best options for you', overlayAir: 'Preparing your ticket request',
    steps: ['Matching destinations', 'Adding your date and travellers', 'Sorting the results'],
    stepsAir: ['Writing down your route', 'Adding your date and passengers', 'Opening the request form'],
    trust: ['Our own tour hosts', 'Office in Motijheel', 'Talk to us on WhatsApp'],
    everywhere: 'All destinations', brand: 'VromonChokro',
  },
} as const;

const clampInt = (v: string | undefined, min: number, max: number, dflt: number) => {
  const n = parseInt(v || '', 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : dflt;
};

/**
 * Booking-first search with one tab per service. Destination, date and party size carry
 * through to the results page and on to the enquiry form, so the guest never retypes them.
 * Air tickets have no online inventory, so that tab opens a pre-filled enquiry instead.
 */
export function SearchDock({ locale, options, initial, floating = true }: Props) {
  const router = useRouter();
  const L = TEXT[locale];
  const uid = useId().replace(/:/g, '');
  const id = 'sd';
  const [type, setType] = useState<SearchType>(TYPES.includes(initial?.type as SearchType) ? (initial!.type as SearchType) : 'tour');
  const [q, setQ] = useState(initial?.q || '');
  const [from, setFrom] = useState(initial?.from || '');
  const [date, setDate] = useState(initial?.date || '');
  const [adults, setAdults] = useState(clampInt(initial?.adults, 1, 50, 2));
  const [children, setChildren] = useState(clampInt(initial?.children, 0, 20, 0));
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
  const num = (n: number) => (locale === 'bn' ? n.toLocaleString('bn-BD') : String(n));
  const paxText = isVisa
    ? `${num(adults)} ${L.person}`.trim()
    : `${num(adults)} ${L.adultShort}${kids ? ` · ${num(kids)} ${L.childShort}` : ''}`;
  const suggestions = type === 'air' ? [] : options[type] || [];

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const p = new URLSearchParams();
    if (q.trim()) p.set('q', q.trim());
    if (date) p.set('date', date);
    p.set('adults', String(adults));
    if (kids) p.set('children', String(kids));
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

  const box = 'relative flex min-w-0 items-center gap-3 rounded-lg border border-sand-200 bg-white px-3.5 py-2.5 transition-colors focus-within:border-forest-600 hover:border-sand-300';
  const labelCls = 'block text-[0.7rem] font-semibold uppercase tracking-wide text-ink-500';

  return (
    <>
      <form
        role="search"
        onSubmit={submit}
        className={floating ? 'container-x relative z-10 pb-6 md:absolute md:inset-x-0 md:bottom-0 md:translate-y-1/2 md:pb-0' : ''}
      >
        <div className="rounded-[var(--radius-card)] bg-white text-ink-900 shadow-[0_24px_60px_-24px_rgb(7_31_23/0.55)]">
          <div role="tablist" aria-label={L.services} className="no-scrollbar flex gap-1 overflow-x-auto border-b border-sand-200 px-3 pt-3 md:px-5">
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
                    'relative flex shrink-0 items-center gap-2 rounded-t-md px-3.5 pb-3 pt-2 text-sm font-semibold transition-colors',
                    on ? 'text-forest-900' : 'text-ink-500 hover:text-forest-800',
                  )}
                >
                  <span className={cn('grid size-8 place-items-center rounded-full transition-colors', on ? 'bg-forest-800 text-white' : 'bg-sand-100 text-forest-700')}>
                    <Icon aria-hidden className="size-4" />
                  </span>
                  {L.tabs[k]}
                  <span aria-hidden className={cn('absolute inset-x-2 bottom-0 h-0.5 rounded-full transition-colors', on ? 'bg-ember-600' : 'bg-transparent')} />
                </button>
              );
            })}
          </div>

          <div id={`${uid}-panel`} role="tabpanel" className="p-3 md:p-4">
            <div className={cn('grid gap-2.5 md:gap-3', type === 'air' ? 'md:grid-cols-[1fr_1fr_1fr_1fr_auto]' : 'md:grid-cols-[1.5fr_1fr_1fr_auto]')}>
              {type === 'air' ? (
                <label htmlFor={`${id}-from`} className={box}>
                  <Plane aria-hidden className="size-5 shrink-0 -rotate-45 text-forest-700" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className={labelCls}>{L.from}</span>
                    <input id={`${id}-from`} value={from} onChange={(e) => setFrom(e.target.value)} placeholder={L.fromPh} className="w-full bg-transparent text-base outline-none placeholder:text-ink-300" autoComplete="off" />
                  </span>
                </label>
              ) : null}
              <label htmlFor={`${id}-q`} className={box}>
                <MapPin aria-hidden className="size-5 shrink-0 text-forest-700" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className={labelCls}>{L.where[type]}</span>
                  <input id={`${id}-q`} list={suggestions.length ? `${id}-list` : undefined} value={q} onChange={(e) => setQ(e.target.value)} placeholder={L.ph[type]} className="w-full bg-transparent text-base outline-none placeholder:text-ink-300" autoComplete="off" />
                  {suggestions.length ? <datalist id={`${id}-list`}>{suggestions.map((s) => <option key={s} value={s} />)}</datalist> : null}
                </span>
              </label>
              <label htmlFor={`${id}-d`} className={box}>
                <CalendarDays aria-hidden className="size-5 shrink-0 text-forest-700" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className={labelCls}>{L.date[type]}</span>
                  <input id={`${id}-d`} type="date" min={today || undefined} value={date} onChange={(e) => setDate(e.target.value)} aria-describedby={`${id}-d-hint`} className="w-full bg-transparent text-base outline-none" />
                  <span id={`${id}-d-hint`} className="sr-only">{L.anyDate}</span>
                </span>
              </label>
              <div ref={paxRef} className="relative">
                <button type="button" id={`${id}-p`} aria-haspopup="dialog" aria-expanded={paxOpen} onClick={() => setPaxOpen((v) => !v)} className={cn(box, 'w-full text-left', paxOpen && 'border-forest-600')}>
                  <Users aria-hidden className="size-5 shrink-0 text-forest-700" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className={labelCls}>{L.pax[type]}</span>
                    <span className="truncate text-base">{paxText}</span>
                  </span>
                </button>
                {paxOpen ? (
                  <div role="dialog" aria-label={L.pax[type]} className="absolute right-0 top-full z-30 mt-2 w-[min(20rem,calc(100vw-2.5rem))] rounded-lg border border-sand-200 bg-white p-4 shadow-[0_20px_50px_-20px_rgb(7_31_23/0.45)]">
                    <Counter label={isVisa ? L.applicants : L.adults} hint={isVisa ? L.applicantsHint : L.adultsHint} value={adults} min={1} max={50} onChange={setAdults} num={num} />
                    {!isVisa ? <Counter label={L.children} hint={L.childrenHint} value={children} min={0} max={20} onChange={setChildren} num={num} /> : null}
                    <button type="button" onClick={() => setPaxOpen(false)} className="mt-3 h-10 w-full rounded-md bg-forest-800 text-sm font-semibold text-white hover:bg-forest-900">{L.done}</button>
                  </div>
                ) : null}
              </div>
              <button type="submit" className="flex h-14 items-center justify-center gap-2 rounded-lg bg-ember-600 px-7 font-semibold text-white transition-colors hover:bg-ember-700 md:h-auto">
                <Search aria-hidden className="size-5" />
                {type === 'air' ? L.airBtn : L.search}
              </button>
            </div>
            {type === 'air' ? <p className="mt-3 text-sm text-ink-500">{L.airNote}</p> : null}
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

function SearchOverlay({ L, air, chips }: { L: (typeof TEXT)[Locale]; air: boolean; chips: string[] }) {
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
