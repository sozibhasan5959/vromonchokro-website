'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, CheckCircle2, Loader2, MapPin, MessageCircle, Minus, Plus, Trash2 } from 'lucide-react';
import { DateInput } from '@/components/DateInput';
import { cn } from '@/lib/cn';
import { dmy } from '@/lib/dates';
import { addDays, hotelKey, nightsOf, REGIONS, wishesFor, type Region, type Stop } from '@/lib/dream';
import type { PartText } from '@/lib/site-parts';
import { PdfButton } from '@/components/booking/PdfButton';
import { TripPaper, type TripBusiness, type TripPlan } from './TripPaper';
import { digits, formatMoney, type Locale } from '@/lib/i18n';
import { CImage } from './CImage';
import { Field, inputCls } from './fields';
import { Honeypot, useFormSubmit } from './useFormSubmit';

type Place = { name: string; image: string | null; region: Region };
type Props = { locale: Locale; text: PartText<'plan'>; choices: PartText<'choice'>; places: Place[]; whatsapp: string; business: TripBusiness; defaults?: { region?: Region; place?: string; date?: string; end?: string; adults?: number; children?: number } };

const fill = (x: string, v: Record<string, string | number>) => x.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

const chip = (on: boolean) => cn('inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 py-2 text-[15px] font-semibold transition-colors', on ? 'border-forest-900 bg-forest-900 text-white' : 'border-sand-300 bg-white text-ink-700 hover:border-forest-700');

function Chips({ map, value, onPick, label, name }: { map: Record<string, string>; value: string[]; onPick: (k: string) => void; label: string; name: string }) {
  return (
    <div role="group" aria-label={label}>
      <p className="mb-2 text-sm font-semibold text-ink-700">{label}</p>
      <div className="flex flex-wrap gap-2">
        {Object.entries(map).map(([k, l]) => <button key={k} type="button" aria-pressed={value.includes(k)} data-testid={`${name}-${k}`} className={chip(value.includes(k))} onClick={() => onPick(k)}>{value.includes(k) ? <Check aria-hidden className="size-4" /> : null}{l}</button>)}
      </div>
    </div>
  );
}

function Stepper({ label, hint, value, min, max, set, locale, less, more, testid }: { label: string; hint?: string; value: number; min: number; max: number; set: (n: number) => void; locale: Locale; less: string; more: string; testid?: string }) {
  const b = 'grid size-10 place-items-center rounded-full border border-sand-300 text-forest-900 transition-colors hover:border-forest-700 disabled:opacity-35';
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-sand-200 bg-white px-4 py-2.5">
      <span className="font-semibold leading-tight text-ink-900">{label}{hint ? <span className="block text-xs font-normal text-ink-500">{hint}</span> : null}</span>
      <span className="flex items-center gap-3">
        <button type="button" className={b} disabled={value <= min} aria-label={`${label}: ${less}`} onClick={() => set(value - 1)}><Minus aria-hidden className="size-4" /></button>
        <span className="w-7 text-center font-display text-lg font-bold tabular-nums" aria-live="polite">{digits(value, locale)}</span>
        <button type="button" className={b} disabled={value >= max} aria-label={`${label}: ${more}`} data-testid={testid} onClick={() => set(value + 1)}><Plus aria-hidden className="size-4" /></button>
      </span>
    </div>
  );
}

/** The guest's own trip, step by step: where, when and who, travel and stay, budget and contact. */
export function DreamForm({ locale, text: L, choices: C, places: allPlaces, whatsapp, business, defaults }: Props) {
  const { state, submit } = useFormSubmit('/api/public/dream-tour');
  const [step, setStep] = useState(0);
  const [region, setRegion] = useState<Region>(() => defaults?.region || allPlaces.find((p) => p.name.toLowerCase() === defaults?.place?.toLowerCase())?.region || 'domestic');
  const abroad = region === 'international';
  const places = allPlaces.filter((p) => p.region === region);
  // A date range from the search box sets the nights of the first place.
  const [firstNights] = useState(() => (defaults?.date && defaults.end && defaults.end >= defaults.date ? Math.min(60, daysBetween(defaults.date, defaults.end)) : 2));
  const [stops, setStops] = useState<Stop[]>(() => (defaults?.place ? [{ place: defaults.place, nights: firstNights }] : []));
  const [typed, setTyped] = useState('');
  const [d, setD] = useState({
    start_date: defaults?.date || '', flexible: false, boarding: '', air_ticket: '', group_type: '', couples: 1, adults: defaults?.adults || 2, children: defaults?.children || 0,
    transport: [] as string[], stay_class: '', rooms: 1, stay_wish: '', meals: '', wishes: [] as string[], budget: '', budget_per: 'person', message: '', name: '', phone: '', email: '',
  });
  const set = <K extends keyof typeof d>(k: K, v: (typeof d)[K]) => setD((x) => ({ ...x, [k]: v }));
  const flip = (k: 'transport' | 'wishes', v: string) => set(k, d[k].includes(v) ? d[k].filter((x) => x !== v) : [...d[k], v]);
  const [sent, setSent] = useState<TripPlan | null>(null);
  // Suggestions follow the group until the guest sets a number themselves.
  const [own, setOwn] = useState({ people: !!defaults?.adults, rooms: false });
  function pickGroup(k: string) {
    const g = d.group_type === k ? '' : k;
    const left = d.group_type === 'solo' || d.group_type === 'couple';
    const usual: Record<string, number> = { family: 2, friends: 4, office: 10 };
    const adults = g === 'solo' ? 1 : g === 'couple' ? d.couples * 2 : !own.people || left ? usual[g] || 2 : Math.max(d.adults, g === 'friends' ? 2 : 1);
    const okay = wishesFor(region, g);
    setD((x) => ({ ...x, group_type: g, adults, children: g === 'solo' || g === 'couple' ? 0 : x.children, wishes: x.wishes.filter((w) => okay.includes(w)) }));
  }
  const rooms = own.rooms ? d.rooms : d.group_type === 'couple' ? d.couples : Math.max(1, Math.ceil(d.adults / 2));
  function changeRegion(k: Region) {
    if (k === region) return;
    setRegion(k); setStops([]); setWarn(''); setTyped('');
    setD((x) => ({ ...x, stay_wish: '', wishes: x.wishes.filter((w) => wishesFor(k, x.group_type).includes(w)) }));
  }
  const [warn, setWarn] = useState('');
  const top = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  const [today, setToday] = useState('');
  useEffect(() => { setToday(new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10)); }, []);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    top.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    top.current?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
  }, [step, state.status === 'done']); // eslint-disable-line react-hooks/exhaustive-deps

  const has = (p: string) => stops.some((s) => s.place.toLowerCase() === p.toLowerCase());
  const toggle = (p: string) => { setWarn(''); setStops((x) => (has(p) ? x.filter((s) => s.place.toLowerCase() !== p.toLowerCase()) : [...x, { place: p, nights: x.length ? 2 : firstNights }].slice(0, 12))); };
  function addTyped() { const p = typed.trim().slice(0, 120); if (p.length < 2) return; if (!has(p)) toggle(p); setTyped(''); }
  const move = (i: number, by: number) => setStops((x) => { const y = [...x]; const [m] = y.splice(i, 1); y.splice(i + by, 0, m); return y; });
  function next() {
    if (step === 0) {
      const p = typed.trim();
      if (p.length >= 2) { addTyped(); setStep(1); return; }
      if (!stops.length) { setWarn(L.needStop); return; }
    }
    setWarn(''); setStep(step + 1);
  }
  const err = (k: string) => { const c = state.fields?.[k]; return c ? (L.err as Record<string, string>)[c] || L.err.required : undefined; };
  const n = nightsOf(stops);
  const back = d.start_date ? addDays(d.start_date, n) : '';
  /** The return date and the nights are one thing: a later return adds nights to the last place, an earlier one takes them away. */
  function setBack(v: string) {
    if (!v) return;
    if (!d.start_date) { set('start_date', addDays(v, -n)); return; }
    let diff = daysBetween(d.start_date, v) - n;
    if (daysBetween(d.start_date, v) < 0) return;
    setStops((x) => {
      const y = x.map((q) => ({ ...q }));
      for (let i = y.length - 1; i >= 0 && diff; i--) { const now = Math.min(60, Math.max(0, y[i].nights + diff)); diff -= now - y[i].nights; y[i].nights = now; }
      return y;
    });
  }
  const steps = L.steps.map((x, i) => (abroad && i === 2 ? L.stepAbroad : x));
  const title = abroad && step === 2 ? L.qAbroad : L.q[step];
  const wishMap = Object.fromEntries(wishesFor(region, d.group_type).map((k) => [k, C.wish[k] || k]));
  const hotel = (L.hotels as Record<string, string>)[hotelKey(stops[0]?.place, region)];
  const plan = (): TripPlan => ({
    reference: '', name: d.name, region, stops, boarding: abroad ? '' : d.boarding, start: d.start_date, flexible: d.flexible, group: d.group_type, couples: d.group_type === 'couple' ? d.couples : 0, adults: d.adults, children: d.children,
    transport: abroad ? [] : d.transport, air: abroad ? d.air_ticket : '', stay: d.stay_class, rooms, wish: d.stay_wish, meals: d.meals, wishes: d.wishes, budget: Number(d.budget) || 0, per: d.budget_per as 'person' | 'total', message: d.message,
    made: today, cover: allPlaces.find((p) => stops.some((x) => x.place.toLowerCase() === p.name.toLowerCase()) && p.image)?.image || '',
  });

  if (state.status === 'done') {
    const ref = String(state.data?.reference || '');
    return (
      <div ref={top} role="status" className="mx-auto max-w-xl scroll-mt-28 rounded-3xl bg-white p-8 text-center shadow-[var(--shadow-lift)] md:p-12" data-testid="dream-done">
        <CheckCircle2 aria-hidden className="mx-auto size-12 text-forest-800" />
        <h2 tabIndex={-1} className="mt-4 text-2xl font-bold text-forest-950 outline-none md:text-3xl">{L.doneT}</h2>
        <p className="mt-3 text-ink-700">{L.doneP}</p>
        <p className="mt-2 font-semibold text-forest-900">{d.phone}</p>
        <div className="mt-6 rounded-2xl bg-forest-50 px-5 py-4"><p className="text-sm text-ink-500">{L.ref}</p><p className="font-display text-2xl font-bold tracking-wide text-forest-900" data-testid="dream-reference">{ref}</p></div>
        {sent ? (
          <div className="mt-6">
            <PdfButton label={L.pdf} busyLabel={L.pdfBusy} errorText={L.pdfFail} selector=".trip-paper" fileName={`VromonChokro-${ref}.pdf`} className="inline-flex min-h-13 w-full items-center justify-center gap-2 rounded-full bg-ember-600 px-7 font-bold text-white hover:bg-ember-700 disabled:opacity-70 sm:w-auto" />
            <p className="mx-auto mt-3 max-w-md text-sm text-ink-500">{L.keep}</p>
            <TripPaper plan={{ ...sent, reference: ref }} text={L.paper} choices={C} business={business} locale={locale} />
          </div>
        ) : null}
        {whatsapp ? <a href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(`${L.waText}: ${ref}`)}`} target="_blank" rel="noopener noreferrer" className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#1a8f49] px-6 py-3 font-semibold text-white hover:bg-[#157a3e]"><MessageCircle aria-hidden className="size-5" />{L.wa}</a> : null}
      </div>
    );
  }

  const summary = (
    <div className="rounded-3xl bg-forest-900 p-6 text-white" data-testid="dream-summary">
      <p className="font-display text-lg font-bold">{L.summary}</p>
      {stops.length ? (
        <ol className="relative mt-5 space-y-5 pl-7 before:absolute before:bottom-2 before:left-[7px] before:top-2 before:w-px before:bg-white/30">
          <li className="relative text-white/70"><span aria-hidden className="absolute -left-7 top-1.5 size-[15px] rounded-full border-2 border-white/60 bg-forest-900" />{(!abroad && d.boarding) || (abroad && locale === 'en' ? 'Bangladesh' : abroad ? 'বাংলাদেশ' : L.yourCity)}</li>
          {stops.map((s) => <li key={s.place} className="relative"><span aria-hidden className="absolute -left-7 top-1.5 size-[15px] rounded-full bg-ember-600 ring-4 ring-ember-600/25" /><span className="font-semibold">{s.place}</span><span className="block text-sm text-white/70">{s.nights ? `${digits(s.nights, locale)} ${L.nights}` : L.day}</span></li>)}
          <li className="relative text-white/70"><span aria-hidden className="absolute -left-7 top-1.5 size-[15px] rounded-full border-2 border-white/60 bg-forest-900" />{L.back2}{back ? `: ${digits(dmy(back), locale)}` : locale === 'bn' ? '' : ` ${abroad ? 'Bangladesh' : d.boarding || L.yourCity}`}</li>
        </ol>
      ) : <p className="mt-3 text-white/70">{L.none}</p>}
      <dl className="mt-6 space-y-1.5 border-t border-white/15 pt-4 text-sm text-white/80">
        <dd>{d.start_date ? `${digits(dmy(d.start_date), locale)}${n ? ` – ${digits(dmy(back), locale)}` : ''}` : L.undecided}{n ? ` · ${digits(n, locale)} ${L.nights}` : ''}</dd>
        <dd>{digits(d.adults + d.children, locale)} {L.people}{d.group_type ? ` · ${C.group[d.group_type]}` : ''}</dd>
        {abroad && d.air_ticket ? <dd>{C.air[d.air_ticket]}</dd> : null}
        {!abroad && d.transport.length ? <dd>{d.transport.map((x) => C.by[x]).join(', ')}</dd> : null}
        {d.stay_class ? <dd>{C.stay[d.stay_class]}{d.stay_wish ? ` · ${d.stay_wish}` : ''}</dd> : null}
        {Number(d.budget) > 0 ? <dd className="font-semibold text-white">{formatMoney(d.budget, 'BDT', locale)} {d.budget_per === 'person' ? L.per : L.total}{d.budget_per === 'person' && d.adults + d.children > 1 ? <span className="block font-normal text-white/75">{fill(L.paper.totalFor, { n: digits(d.adults + d.children, locale), sum: formatMoney(Number(d.budget) * (d.adults + d.children), 'BDT', locale) || '' })}</span> : null}</dd> : null}
      </dl>
    </div>
  );

  return (
    <div ref={top} className="grid scroll-mt-28 gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-8">
      <form noValidate className="relative rounded-3xl bg-white p-5 shadow-[var(--shadow-lift)] sm:p-8" data-testid="dream-form"
        onKeyDown={(e) => { if (e.key === 'Enter' && step < 3 && (e.target as HTMLElement).tagName === 'INPUT') { e.preventDefault(); } }}
        onSubmit={(e) => { e.preventDefault(); if (step < 3) { next(); return; } setSent(plan()); void submit(e.currentTarget, { ...d, region, rooms, boarding: abroad ? '' : d.boarding, transport: abroad ? [] : d.transport, air_ticket: abroad ? d.air_ticket : '', couples: d.group_type === 'couple' ? d.couples : '', stops, locale }); }}>
        <Honeypot />
        <ol className="mb-7 grid grid-cols-4 gap-2">
          {steps.map((s, i) => (
            <li key={s}><button type="button" disabled={i > step} aria-current={i === step ? 'step' : undefined} onClick={() => setStep(i)} className="block w-full text-left disabled:cursor-default">
              <span className={cn('block h-1.5 rounded-full transition-colors', i <= step ? 'bg-ember-600' : 'bg-sand-200')} />
              <span className={cn('mt-2 hidden text-xs font-semibold sm:block', i === step ? 'text-forest-950' : 'text-ink-500')}>{s}</span>
            </button></li>
          ))}
        </ol>
        <h2 tabIndex={-1} className="text-2xl font-bold text-forest-950 outline-none md:text-[1.9rem]">{title}</h2>
        <p className="mt-2 text-ink-500">{L.s[step]}</p>

        <div className="mt-6">
          {step === 0 ? (
            <div className="space-y-6">
              <div role="group" aria-label={L.region} className="inline-grid grid-cols-2 rounded-full border border-sand-300 bg-sand-100/70 p-1" data-testid="trip-region">
                {(Object.keys(REGIONS) as Region[]).map((k) => <button key={k} type="button" aria-pressed={region === k} data-testid={`region-${k}`} onClick={() => changeRegion(k)} className={cn('min-h-10 rounded-full px-5 font-semibold transition-colors', region === k ? 'bg-forest-900 text-white' : 'text-ink-700 hover:text-forest-950')}>{L[k]}</button>)}
              </div>
              {places.length ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {places.slice(0, 9).map((p) => {
                    const on = has(p.name);
                    return (
                      <button key={p.name} type="button" aria-pressed={on} data-testid="dream-place" onClick={() => toggle(p.name)}
                        className={cn('group relative aspect-[4/3] overflow-hidden rounded-2xl bg-forest-800 text-left outline-offset-2', on && 'ring-[3px] ring-ember-600 ring-offset-2')}>
                        {p.image ? <CImage src={p.image} alt="" fill sizes="(max-width: 640px) 45vw, 220px" className="object-cover transition-transform duration-500 group-hover:scale-105" /> : null}
                        <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                        <span className="absolute inset-x-3 bottom-2.5 font-bold leading-tight text-white">{p.name}</span>
                        {on ? <span aria-hidden className="absolute right-2.5 top-2.5 grid size-7 place-items-center rounded-full bg-ember-600 text-white"><Check className="size-4" strokeWidth={3} /></span> : null}
                      </button>
                    );
                  })}
                </div>
              ) : null}
              <div className="flex flex-wrap gap-2">{[...places.slice(9).map((p) => p.name), ...L.more[abroad ? 'abroad' : 'bd']].filter((p, i, a) => a.indexOf(p) === i && !places.slice(0, 9).some((x) => x.name === p)).map((p) => <button key={p} type="button" aria-pressed={has(p)} className={chip(has(p))} data-testid="dream-more" onClick={() => toggle(p)}>{has(p) ? <Check aria-hidden className="size-4" /> : null}{p}</button>)}</div>
              <div className="flex gap-2">
                <label htmlFor="dream-other" className="sr-only">{L.other}</label>
                <input id="dream-other" value={typed} maxLength={120} placeholder={L.other} className={inputCls()} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTyped(); } }} />
                <button type="button" onClick={addTyped} disabled={typed.trim().length < 2} className="shrink-0 rounded-md bg-forest-900 px-5 font-semibold text-white disabled:opacity-40">{L.add}</button>
              </div>
              {stops.length ? (
                <div>
                  <p className="mb-2 text-sm font-semibold text-ink-700">{L.route}</p>
                  <ul className="divide-y divide-sand-200 rounded-2xl border border-sand-200" data-testid="dream-stops">
                    {stops.map((s, i) => (
                      <li key={s.place} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                        <MapPin aria-hidden className="size-5 shrink-0 text-ember-600" />
                        <span className="min-w-0 flex-1 font-semibold text-forest-950">{s.place}</span>
                        <span className="flex items-center gap-2">
                          <button type="button" aria-label={`${s.place}: ${L.less}`} disabled={!s.nights} onClick={() => setStops((x) => x.map((y, j) => (j === i ? { ...y, nights: y.nights - 1 } : y)))} className="grid size-9 place-items-center rounded-full border border-sand-300 disabled:opacity-35"><Minus aria-hidden className="size-4" /></button>
                          <span className="min-w-14 text-center text-sm font-bold tabular-nums" aria-live="polite">{s.nights ? `${digits(s.nights, locale)} ${L.nights}` : L.day}</span>
                          <button type="button" aria-label={`${s.place}: ${L.plus}`} disabled={s.nights >= 60} onClick={() => setStops((x) => x.map((y, j) => (j === i ? { ...y, nights: y.nights + 1 } : y)))} className="grid size-9 place-items-center rounded-full border border-sand-300 disabled:opacity-35"><Plus aria-hidden className="size-4" /></button>
                        </span>
                        <span className="flex">
                          {stops.length > 1 ? <><button type="button" aria-label={`${s.place}: ${L.up}`} disabled={!i} onClick={() => move(i, -1)} className="grid size-9 place-items-center text-ink-500 disabled:opacity-25"><ArrowUp aria-hidden className="size-4" /></button>
                            <button type="button" aria-label={`${s.place}: ${L.down}`} disabled={i === stops.length - 1} onClick={() => move(i, 1)} className="grid size-9 place-items-center text-ink-500 disabled:opacity-25"><ArrowDown aria-hidden className="size-4" /></button></> : null}
                          <button type="button" aria-label={`${s.place}: ${L.remove}`} onClick={() => setStops((x) => x.filter((_, j) => j !== i))} className="grid size-9 place-items-center text-ink-500 hover:text-ember-700"><Trash2 aria-hidden className="size-4" /></button>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}

          {step === 1 ? (
            <div className="space-y-6">
              <div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={L.date} htmlFor="dream-date" error={err('start_date')}><DateInput id="dream-date" value={d.start_date} min={today || undefined} lang={locale} className={inputCls(err('start_date'))} onChange={(v) => set('start_date', v)} /></Field>
                  <Field label={L.end} htmlFor="dream-end"><DateInput id="dream-end" value={back} min={d.start_date || today || undefined} lang={locale} className={inputCls()} onChange={setBack} /></Field>
                </div>
                <p className="mt-2 text-sm text-ink-500" data-testid="trip-length">{n ? <b className="font-semibold text-forest-900">{fill(L.length, { n: digits(n, locale) })}. </b> : null}{L.autoEnd}</p>
              </div>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 text-ink-700"><input type="checkbox" checked={d.flexible} onChange={(e) => set('flexible', e.target.checked)} className="size-5 accent-forest-900" />{L.flex}</label>
              {abroad ? (
                <Chips name="air" map={C.air} value={[d.air_ticket]} label={L.air} onPick={(k) => set('air_ticket', d.air_ticket === k ? '' : k)} />
              ) : (
                <Field label={L.from} htmlFor="dream-from"><input id="dream-from" list="dream-from-list" value={d.boarding} maxLength={160} placeholder={L.fromPh} className={inputCls()} onChange={(e) => set('boarding', e.target.value)} /><datalist id="dream-from-list">{L.start.map((x) => <option key={x} value={x} />)}</datalist></Field>
              )}
              <Chips name="group" map={C.group} value={[d.group_type]} label={L.group} onPick={pickGroup} />
              {d.group_type === 'solo' ? <p className="rounded-xl border border-sand-200 px-4 py-3.5 font-semibold text-ink-900" data-testid="solo-line">{L.solo}</p> : d.group_type === 'couple' ? (
                <div className="grid items-center gap-3 sm:grid-cols-2">
                  <Stepper label={L.couples} value={d.couples} min={1} max={100} set={(v) => { setOwn((o) => ({ ...o, people: true })); setD((x) => ({ ...x, couples: v, adults: v * 2 })); }} locale={locale} less={L.less} more={L.plus} testid="couples-more" />
                  <p className="px-1 text-ink-500" data-testid="couple-line">{fill(L.coupleLine, { n: digits(d.couples * 2, locale) })}</p>
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Stepper label={L.adults} value={d.adults} min={d.group_type === 'friends' ? 2 : 1} max={500} set={(v) => { setOwn((o) => ({ ...o, people: true })); set('adults', v); }} locale={locale} less={L.less} more={L.plus} testid="adults-more" />
                  <Stepper label={L.children} hint={L.childHint} value={d.children} min={0} max={200} set={(v) => set('children', v)} locale={locale} less={L.less} more={L.plus} testid="children-more" />
                </div>
              )}
            </div>
          ) : null}

          {step === 2 ? (
            <div className="space-y-6">
              {abroad ? null : <Chips name="by" map={C.by} value={d.transport} label={L.transport} onPick={(k) => flip('transport', k)} />}
              <Chips name="stay" map={C.stay} value={[d.stay_class]} label={L.stay} onPick={(k) => set('stay_class', d.stay_class === k ? '' : k)} />
              <div className="grid gap-4 sm:grid-cols-[1fr_220px] sm:items-end">
                <Field label={`${L.wish} (${fill(L.example, { name: hotel })})`} htmlFor="dream-wish"><input id="dream-wish" value={d.stay_wish} maxLength={255} placeholder={L.wishPh} className={inputCls()} onChange={(e) => set('stay_wish', e.target.value)} /></Field>
                <Stepper label={L.rooms} value={rooms} min={1} max={200} set={(v) => { setOwn((o) => ({ ...o, rooms: true })); set('rooms', v); }} locale={locale} less={L.less} more={L.plus} />
              </div>
              <Chips name="meals" map={C.meals} value={[d.meals]} label={L.meals} onPick={(k) => set('meals', d.meals === k ? '' : k)} />
              <Chips name="wish" map={wishMap} value={d.wishes} label={`${L.wishes} (${L.optional})`} onPick={(k) => flip('wishes', k)} />
            </div>
          ) : null}

          {step === 3 ? (
            <div className="space-y-5">
              <div>
                <label htmlFor="dream-budget" className="mb-1.5 block text-sm font-semibold text-ink-700">{L.budget} <span className="font-normal text-ink-500">({L.optional})</span></label>
                <div className="flex flex-wrap gap-2">
                  <input id="dream-budget" inputMode="numeric" value={d.budget} placeholder="15000" className={cn(inputCls(), 'max-w-52 text-lg font-bold')} onChange={(e) => set('budget', e.target.value.replace(/[০-৯]/g, (x) => String('০১২৩৪৫৬৭৮৯'.indexOf(x))).replace(/\D/g, '').slice(0, 9))} />
                  {(['person', 'total'] as const).map((k) => <button key={k} type="button" aria-pressed={d.budget_per === k} className={chip(d.budget_per === k)} onClick={() => set('budget_per', k)}>{k === 'person' ? L.per : L.total}</button>)}
                </div>
              </div>
              <Field label={`${L.msg} (${L.optional})`} htmlFor="dream-msg"><textarea id="dream-msg" rows={4} maxLength={3000} value={d.message} placeholder={L.msgPh} className={inputCls()} onChange={(e) => set('message', e.target.value)} /></Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={L.name} htmlFor="dream-name" error={err('name')}><input id="dream-name" autoComplete="name" value={d.name} maxLength={120} aria-invalid={!!err('name')} className={inputCls(err('name'))} onChange={(e) => set('name', e.target.value)} /></Field>
                <Field label={L.phone} htmlFor="dream-phone" error={err('phone')}><input id="dream-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="01XXXXXXXXX" value={d.phone} maxLength={30} aria-invalid={!!err('phone')} className={inputCls(err('phone'))} onChange={(e) => set('phone', e.target.value)} /></Field>
              </div>
              <Field label={L.email} htmlFor="dream-email" error={err('email')}><input id="dream-email" type="email" autoComplete="email" value={d.email} maxLength={190} aria-invalid={!!err('email')} className={inputCls(err('email'))} onChange={(e) => set('email', e.target.value)} /></Field>
            </div>
          ) : null}
        </div>

        {warn || state.status === 'error' ? <p role="alert" className="mt-5 rounded-lg bg-ember-50 px-4 py-3 text-sm font-semibold text-ember-700">{warn || (state.error === 'tooMany' ? L.tooMany : state.error === 'formError' ? L.fix : L.fail)}</p> : null}
        <div className="mt-8 flex items-center justify-between gap-3 border-t border-sand-200 pt-5">
          {step ? <button type="button" onClick={() => { setWarn(''); setStep(step - 1); }} className="inline-flex min-h-12 items-center gap-2 rounded-full px-3 font-semibold text-ink-700 hover:text-forest-950"><ArrowLeft aria-hidden className="size-4" />{L.back}</button> : <span />}
          <button key={step === 3 ? 'send' : 'next'} type="submit" disabled={state.status === 'sending'} data-testid={step === 3 ? 'dream-send' : 'dream-next'}
            className="inline-flex min-h-12 items-center gap-2 rounded-full bg-ember-600 px-7 font-bold text-white transition-colors hover:bg-ember-700 disabled:opacity-70">
            {state.status === 'sending' ? <><Loader2 aria-hidden className="size-5 animate-spin" />{L.sending}</> : step === 3 ? L.send : <>{L.next}<ArrowRight aria-hidden className="size-5" /></>}
          </button>
        </div>
        <p className="mt-4 text-sm text-ink-500">{L.free}</p>
      </form>
      <aside className="hidden lg:block"><div className="sticky top-28">{summary}</div></aside>
      {step === 3 ? <div className="lg:hidden">{summary}</div> : null}
    </div>
  );
}
