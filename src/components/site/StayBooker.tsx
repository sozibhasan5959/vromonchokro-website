'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BedDouble, CalendarCheck2, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Images, Loader2, Lock, Minus, Play, Plus, ShieldCheck, Trash2, Users } from 'lucide-react';
import { Field, inputCls } from './fields';
import { Honeypot, useFormSubmit } from './useFormSubmit';
import { CImage } from './CImage';
import { RoomDialog, type StayRoom as Room } from './RoomDialog';
import { amenityIcon } from './amenity-icon';
import { cn } from '@/lib/cn';
import { digits, formatMoney, type Locale } from '@/lib/i18n';
import { parseVideo } from '@/lib/video';
import { readTrip } from '@/lib/trip-prefill';
import type { Dict } from '@/lib/dictionary';
import { PersonRates, lowestOf } from './PersonRates';
import { quotePerson, type Pricing, type ShareKind } from '@/lib/room-pricing';
import { BoatLayout } from './BoatLayout';
import type { Deck } from '@/lib/boat-layout';

/** The server's pricing for a room, in the shape the shared price maths expects (the server works it out the same way). */
const prOf = (r: Room): Pricing | null => r.pricing ? {
  mode: 'person', rates: r.pricing.rates, discount: r.pricing.discount, maxGuests: r.max_guests, childFree: r.pricing.child_free,
  childReduced: r.pricing.child_reduced, childPrice: r.pricing.child_price, share: !!r.pricing.share, sharePrice: null, shareKinds: r.pricing.share?.kinds || [],
} : null;
/** The room as a day-long trip sees it: its day rate replaces the night price (the server charges the same). */
const dayRoom = (r: Room): Room => {
  const day = r.day_price;
  if (!day) return r;
  const p = r.pricing;
  if (!p) return { ...r, price: day };
  return { ...r, pricing: { ...p, day: true, rates: [{ g: 1, p: day }], discount: 0, child_price: p.child_price === null ? null : Math.min(p.child_price, day), share: p.share ? { ...p.share, price: day } : null } };
};
const KIND_KEY: Record<ShareKind, 'shareKindMale' | 'shareKindFemale' | 'shareKindMixed'> = { male: 'shareKindMale', female: 'shareKindFemale', mixed: 'shareKindMixed' };

type Payload = { from: string; today: string; updated: string | null; connected: boolean; rooms: Room[] };

const addDays = (day: string, n: number) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const addMonths = (ym: string, n: number) => { const d = new Date(`${ym}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };
/** Nights of the stay; the same day in and out is a day-long trip that uses that one day. */
const nightsBetween = (a: string, b: string) => { if (a === b) return [a]; const out: string[] = []; for (let d = a; d < b && out.length < 60; d = addDays(d, 1)) out.push(d); return out; };

/**
 * Rooms of a resort / houseboat with live availability, laid out like a hotel's own booking page:
 * a date + guests bar with an availability calendar, room cards (photo or name opens the room popup)
 * and a sticky "Your stay" card with the price breakdown and the booking form.
 * The server re-checks everything (dates, prices, the partner sheet) when the guest books and again before payment.
 */
export function StayBooker({ slug, locale, t, holdMinutes, boat }: { slug: string; locale: Locale; t: Dict; holdMinutes: number; boat?: { decks: Deck[] } }) {
  const en = locale === 'en';
  const [month, setMonth] = useState<string | null>(null);
  const [today, setToday] = useState('');
  const [free, setFree] = useState<Record<number, Record<string, number>>>({});
  const [allRooms, setRooms] = useState<Room[]>([]);
  const [updated, setUpdated] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [qty, setQty] = useState<Record<number, number>>({});
  const [ci, setCi] = useState<string | null>(null);
  const [co, setCo] = useState<string | null>(null);
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [infants, setInfants] = useState(0);
  /** Seats in a shared room instead of whole rooms. */
  const [share, setShare] = useState<{ roomId: number; kind: ShareKind } | null>(null);
  /** Free beds per shared room, group type and day. */
  const [seatFree, setSeatFree] = useState<Record<number, Record<string, Record<string, number>>>>({});
  const [calOpen, setCalOpen] = useState(true);
  const [guestsOpen, setGuestsOpen] = useState(false);
  const [view, setView] = useState<number | null>(null);
  const asideRef = useRef<HTMLDivElement>(null);
  const guestsRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const { state, submit } = useFormSubmit('/api/public/stay/book');

  const load = useCallback(async (m?: string) => {
    setLoading(true); setFailed(false);
    try {
      const res = await fetch(`/api/public/stay/${encodeURIComponent(slug)}${m ? `?month=${m}` : ''}`, { cache: 'no-store' });
      if (!res.ok) throw new Error();
      const d = (await res.json()) as Payload;
      setToday(d.today); setUpdated(d.updated);
      setRooms(d.rooms);
      setFree((prev) => {
        const next = { ...prev };
        for (const r of d.rooms) { const row = { ...(next[r.id] || {}) }; r.free.forEach((n, i) => { row[addDays(d.from, i)] = n; }); next[r.id] = row; }
        return next;
      });
      setSeatFree((prev) => {
        const next = { ...prev };
        for (const r of d.rooms) {
          const seats = r.pricing?.share?.seats;
          if (!seats) continue;
          const byKind = { ...(next[r.id] || {}) };
          for (const [k, list] of Object.entries(seats)) { const row = { ...(byKind[k] || {}) }; list.forEach((n, i) => { row[addDays(d.from, i)] = n; }); byKind[k] = row; }
          next[r.id] = byKind;
        }
        return next;
      });
      setMonth((cur) => cur || d.from.slice(0, 7));
    } catch { setFailed(true); }
    setLoading(false);
  }, [slug]);

  // Open on the date the guest already searched for (search bar or ?date=), so they are not asked twice.
  useEffect(() => {
    const trip = readTrip();
    if (trip.date) { setCi(trip.date); setCo(trip.end && trip.end > trip.date ? trip.end : addDays(trip.date, 1)); setMonth(trip.date.slice(0, 7)); setCalOpen(false); }
    if (trip.adults) setAdults(trip.adults);
    if (trip.children) setChildren(trip.children);
    void load(trip.date ? trip.date.slice(0, 7) : undefined);
  }, [load]);

  // Guests popover closes on an outside click or Esc.
  useEffect(() => {
    if (!guestsOpen) return;
    const out = (e: MouseEvent) => { if (!guestsRef.current?.contains(e.target as Node)) setGuestsOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setGuestsOpen(false); };
    document.addEventListener('mousedown', out); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', out); document.removeEventListener('keydown', esc); };
  }, [guestsOpen]);

  const nights = ci && co ? nightsBetween(ci, co) : [];
  const dayTrip = !!ci && ci === co;
  const rooms = dayTrip ? allRooms.map(dayRoom) : allRooms;
  /** Free units of a room on a day; undefined = not loaded yet. */
  const freeOn = (id: number, d: string) => free[id]?.[d];
  /** Units of a room free on every night of the stay (all units when no dates yet). */
  const freeFor = (r: Room) => (nights.length ? Math.min(...nights.map((d) => freeOn(r.id, d) ?? r.units)) : r.units);
  const lines = share ? [] : rooms.filter((r) => (qty[r.id] || 0) > 0).map((r) => ({ room: r, n: qty[r.id] }));
  const shareRoom = share ? rooms.find((r) => r.id === share.roomId) || null : null;
  const unitsChosen = share ? 1 : lines.reduce((s, l) => s + l.n, 0);
  // Child age bands come from the property's rooms priced per person (houseboats); other places just count children.
  const policy = rooms.map((r) => r.pricing).find((p) => p && p.child_reduced !== null && p.child_price !== null) || null;
  const perPersonPicked = lines.length ? !!lines[0].room.pricing : null;
  const seatsNeeded = adults + children;
  /** Free beds for the guest's party in a shared room's group on a day (undefined = not loaded). */
  const seatsOn = (roomId: number, kind: string, d: string) => seatFree[roomId]?.[kind]?.[d];
  const seatsFor = (roomId: number, kind: string) => (nights.length ? Math.min(...nights.map((d) => seatsOn(roomId, kind, d) ?? 0)) : undefined);
  /** Calendar number: how many stays of the current choice fit that day (or all free units when nothing is chosen). */
  const dayFree = (d: string) => {
    if (share) { const n = seatsOn(share.roomId, share.kind, d); return n === undefined ? undefined : n >= seatsNeeded ? 1 : 0; }
    if (lines.length) {
      let m: number | undefined;
      for (const l of lines) { const n = freeOn(l.room.id, d); if (n === undefined) return undefined; const k = Math.floor(n / l.n); m = m === undefined ? k : Math.min(m, k); }
      return m;
    }
    return rooms.reduce<number | undefined>((s, r) => { const n = freeOn(r.id, d); return n === undefined ? s : (s || 0) + n; }, undefined);
  };
  const shareFits = !!share && nights.length > 0 && (seatsFor(share.roomId, share.kind) ?? 0) >= seatsNeeded;
  const allFit = share ? shareFits : nights.length > 0 && lines.length > 0 && lines.every((l) => freeFor(l.room) >= l.n);
  const capacity = share ? shareRoom?.max_guests ?? null : lines.length && lines.every((l) => l.room.max_guests) ? lines.reduce((s, l) => s + (l.room.max_guests || 0) * l.n, 0) : null;
  const guestsOk = !capacity || adults + children <= capacity;
  // Price per night: rooms priced per person spread the guests evenly over the rooms (same maths as the server).
  const personQuote = perPersonPicked ? quotePerson(lines.flatMap((l) => Array.from({ length: l.n }, () => ({ roomId: l.room.id, pr: prOf(l.room)! }))), adults, children) : null;
  const shareQuote = share && shareRoom?.pricing?.share ? (() => {
    const cp = shareRoom.pricing!.child_price;
    const payAdults = adults + (cp === null ? children : 0), kids = cp === null ? 0 : children;
    return { rate: shareRoom.pricing!.share!.price, payAdults, kids, childPrice: cp || 0, perNight: shareRoom.pricing!.share!.price * payAdults + kids * (cp || 0) };
  })() : null;
  const childPrice = personQuote ? lines[0].room.pricing?.child_price || 0 : 0;
  const perNight = shareQuote ? shareQuote.perNight : personQuote ? personQuote.perNight : lines.reduce((s, l) => s + l.room.price * l.n, 0);
  const total = perNight * nights.length;
  /** Whole-room price of one line for the summary (per-person rooms: what the guests in its rooms pay). */
  const lineNight = (roomId: number, n: number, price: number) => (personQuote ? personQuote.units.filter((u) => u.roomId === roomId).reduce((s, u) => s + u.amount, 0) : price * n);
  const money = (n: number) => formatMoney(n, 'BDT', locale);
  // Rooms with the very same per-person prices (a houseboat's cabins): show the price table once above the list, not on every card.
  const rateKey = (r: Room) => (r.pricing ? JSON.stringify([r.pricing.rates, r.pricing.discount, r.pricing.child_free, r.pricing.child_reduced, r.pricing.child_price]) : null);
  const perPersonRooms = rooms.filter((r) => r.pricing);
  const keyCount = perPersonRooms.reduce<Record<string, number>>((m, r) => { const k = rateKey(r)!; m[k] = (m[k] || 0) + 1; return m; }, {});
  const topKey = Object.entries(keyCount).sort((a, b) => b[1] - a[1])[0];
  const commonKey = topKey && topKey[1] > 1 ? topKey[0] : null;
  const common = commonKey ? perPersonRooms.find((r) => rateKey(r) === commonKey) || null : null;
  const name = (r: { name_bn: string; name_en: string }) => (en ? r.name_en : r.name_bn) || r.name_bn;

  // Dates changed: never keep more rooms than are free.
  useEffect(() => {
    if (!nights.length) return;
    setQty((q) => {
      let changed = false;
      const next = { ...q };
      for (const r of rooms) { const max = freeFor(r); if ((next[r.id] || 0) > max) { next[r.id] = Math.max(0, max); changed = true; } }
      return changed ? next : q;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ci, co, free]);

  function setRoom(r: Room, n: number) {
    if (n > 0 && share) setShare(null);
    setQty((q) => ({ ...q, [r.id]: Math.max(0, Math.min(n, freeFor(r))) }));
  }
  function pickShare(r: Room, kind: ShareKind) {
    setQty({});
    setShare(share?.roomId === r.id && share.kind === kind ? null : { roomId: r.id, kind });
  }

  function pickDay(d: string) {
    if (d < today) return;
    if (!ci || (ci && co) || d < ci) { setCi(d); setCo(null); return; }
    setCo(d);
    setCalOpen(false);
  }

  function goMonth(n: number) {
    if (!month) return;
    const m = addMonths(month, n);
    if (m < today.slice(0, 7)) return;
    setMonth(m);
    // Two months are shown; fetch when the second one is not loaded yet.
    const probe = `${addMonths(m, 1)}-28`;
    if (rooms[0] && freeOn(rooms[0].id, probe) === undefined) void load(m);
  }

  const months = month ? [month, addMonths(month, 1)] : [];
  const fmtMonth = (ym: string) => new Date(`${ym}-01T00:00:00Z`).toLocaleDateString(en ? 'en-GB' : 'bn-BD', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const fmtDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString(en ? 'en-GB' : 'bn-BD', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const weekdays = useMemo(() => Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2026, 0, 3 + i)).toLocaleDateString(en ? 'en-GB' : 'bn-BD', { weekday: 'narrow', timeZone: 'UTC' })), [en]);
  const fe = (k: string) => (state.fields?.[k] ? (t as Record<string, string>)[state.fields[k]] || t.required : undefined);
  const n = (x: number) => digits(x, locale);
  const nightsText = dayTrip ? t.dayTripStay : t.stayNights.replace('{n}', n(nights.length));
  const viewing = rooms.find((r) => r.id === view) || null;
  const kidsLabel = policy ? t.ppKids.replace('{a}', n((policy.child_free ?? 0) + 1)).replace('{b}', n(policy.child_reduced!)) : t.children;
  const infantsLabel = policy ? t.ppInfants.replace('{b}', n(policy.child_free ?? 0)) : '';
  const guestText = `${n(adults)} ${t.adults}${children ? ` · ${n(children)} ${t.children}` : ''}${policy && infants ? ` · ${n(infants)} ${infantsLabel.split(' (')[0]}` : ''}`;

  /** Shown next to the night price, so guests know the day rate before they pick dates. */
  const dayLine = (r: Room) => (!dayTrip && r.day_price ? <span className="mt-1 block text-[11px] font-semibold text-forest-800" data-testid="day-rate">{(r.pricing ? t.dayRateEach : t.dayRateLine).replace('{price}', money(r.day_price))}</span> : null);

  if (!loading && !failed && !rooms.length) return null;

  const stepper = (label: string, value: number, set: (v: number) => void, min: number, max: number) => (
    <div className="flex items-center justify-between gap-4 py-2">
      <span className="text-sm font-semibold text-forest-950">{label}</span>
      <div className="inline-flex items-center gap-1">
        <button type="button" onClick={() => set(Math.max(min, value - 1))} disabled={value <= min} aria-label={`− ${label}`} className="grid size-8 place-items-center rounded-full ring-1 ring-sand-300 hover:bg-sand-100 disabled:opacity-30"><Minus className="size-4" /></button>
        <span className="w-7 text-center font-bold">{n(value)}</span>
        <button type="button" onClick={() => set(Math.min(max, value + 1))} disabled={value >= max} aria-label={`+ ${label}`} className="grid size-8 place-items-center rounded-full ring-1 ring-sand-300 hover:bg-sand-100 disabled:opacity-30"><Plus className="size-4" /></button>
      </div>
    </div>
  );

  return (
    <section id="availability" className="scroll-mt-28" data-testid="stay-booker">
      {/* Date + guests bar */}
      <div className="rounded-3xl bg-gradient-to-br from-forest-900 via-forest-800 to-forest-700 p-4 text-white shadow-[0_18px_50px_-24px_rgba(18,21,48,.7)] sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="flex items-center gap-2 text-xl font-bold sm:text-2xl"><CalendarCheck2 aria-hidden className="size-6 text-ember-300" />{t.stayTitle}</h2>
          {updated ? <p className="text-xs text-white/60" data-testid="stay-updated">{t.stayUpdated.replace('{time}', digits(updated.slice(0, 16), locale))}</p> : null}
        </div>
        <div className="mt-4 grid gap-2 rounded-2xl bg-white p-2 text-ink-900 sm:grid-cols-[1fr_1fr_1.2fr_auto]">
          <button type="button" onClick={() => setCalOpen(true)} className="rounded-xl px-4 py-2.5 text-left hover:bg-sand-50" aria-expanded={calOpen} aria-controls="stay-calendar">
            <span className="block text-[11px] font-semibold uppercase tracking-wide text-ink-500">{t.stayCheckInLabel}</span>
            <b className="flex items-center gap-1.5 text-sm text-forest-950 sm:text-base"><CalendarDays aria-hidden className="size-4 text-forest-700" />{ci ? fmtDay(ci) : t.stayEditDates}</b>
          </button>
          <button type="button" onClick={() => setCalOpen(true)} className="rounded-xl px-4 py-2.5 text-left hover:bg-sand-50 sm:border-l sm:border-sand-200">
            <span className="block text-[11px] font-semibold uppercase tracking-wide text-ink-500">{t.stayCheckOutLabel}</span>
            <b className="flex items-center gap-1.5 text-sm text-forest-950 sm:text-base"><CalendarDays aria-hidden className="size-4 text-forest-700" />{co ? fmtDay(co) : '—'}</b>
          </button>
          <div ref={guestsRef} className="relative sm:border-l sm:border-sand-200">
            <button type="button" onClick={() => setGuestsOpen((o) => !o)} aria-expanded={guestsOpen} className="w-full rounded-xl px-4 py-2.5 text-left hover:bg-sand-50" data-testid="stay-guests">
              <span className="block text-[11px] font-semibold uppercase tracking-wide text-ink-500">{t.stayGuests}</span>
              <b className="flex items-center gap-1.5 text-sm text-forest-950 sm:text-base"><Users aria-hidden className="size-4 text-forest-700" />{guestText}<ChevronDown className={cn('ml-auto size-4 transition', guestsOpen && 'rotate-180')} /></b>
            </button>
            {guestsOpen ? (
              <div className="absolute left-0 right-0 top-full z-30 mt-2 rounded-2xl bg-white p-4 shadow-2xl ring-1 ring-black/5 sm:left-auto sm:w-72">
                {stepper(t.adults, adults, setAdults, 1, 40)}
                {stepper(kidsLabel, children, setChildren, 0, 20)}
                {policy ? stepper(infantsLabel, infants, setInfants, 0, 10) : null}
                <button type="button" onClick={() => setGuestsOpen(false)} className="mt-2 w-full rounded-full bg-forest-800 py-2 text-sm font-bold text-white">{t.stayDone}</button>
              </div>
            ) : null}
          </div>
          <div className="flex items-center justify-center rounded-xl bg-forest-50 px-4 py-2.5 text-center">
            <span className="text-sm font-bold text-forest-900">{nights.length ? nightsText : '—'}</span>
          </div>
        </div>
      </div>

      {failed ? <p role="alert" className="mt-4 rounded-xl bg-ember-50 px-4 py-3 text-sm text-ember-800">{t.serverError} <button type="button" className="font-semibold underline" onClick={() => load(month || undefined)}>↻</button></p> : null}

      {/* Calendar */}
      <div id="stay-calendar" hidden={!calOpen} className="mt-3 scroll-mt-28 rounded-3xl border border-sand-200 bg-white p-3 shadow-sm sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <button type="button" aria-label={t.stayPrevMonth} className="grid size-9 place-items-center rounded-full bg-sand-50 ring-1 ring-sand-200 hover:bg-sand-100 disabled:opacity-30" disabled={!month || month <= today.slice(0, 7)} onClick={() => goMonth(-1)}><ChevronLeft className="size-5" /></button>
          <p className="text-center text-sm font-semibold text-forest-900" aria-live="polite">{!ci ? t.stayPickIn : !co ? t.stayPickOut : `${dayTrip ? fmtDay(ci) : `${fmtDay(ci)} → ${fmtDay(co)}`} · ${nightsText}`}</p>
          <button type="button" aria-label={t.stayNextMonth} className="grid size-9 place-items-center rounded-full bg-sand-50 ring-1 ring-sand-200 hover:bg-sand-100" disabled={!month} onClick={() => goMonth(1)}><ChevronRight className="size-5" /></button>
        </div>
        {ci && !co ? <p className="mb-3 text-center"><button type="button" onClick={() => pickDay(ci)} className="rounded-full bg-forest-800 px-4 py-2 text-sm font-bold text-white hover:bg-forest-900" data-testid="stay-day-trip">{t.dayTripBtn}</button></p> : null}
        <div className={cn('grid gap-6 md:grid-cols-2', loading && 'opacity-60')} aria-busy={loading}>
          {months.map((m, mi) => {
            const first = `${m}-01`;
            const lead = (new Date(`${first}T00:00:00Z`).getUTCDay() + 1) % 7; // week starts on Saturday
            const len = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate();
            return (
              <div key={m} className={cn(mi === 1 && 'hidden md:block')}>
                <p className="mb-2 text-center font-bold text-forest-950">{fmtMonth(m)}</p>
                <div className="grid grid-cols-7 gap-1 text-center text-xs text-ink-500">{weekdays.map((w, i) => <span key={i} className={cn(i < 1 || i === 6 ? 'text-ember-700' : '')}>{w}</span>)}</div>
                <div className="mt-1 grid grid-cols-7 gap-1">
                  {Array.from({ length: lead }, (_, i) => <span key={`l${i}`} />)}
                  {Array.from({ length: len }, (_, i) => {
                    const d = `${m}-${String(i + 1).padStart(2, '0')}`;
                    const past = d < today;
                    const f = dayFree(d);
                    const full = !past && f === 0;
                    const inRange = ci && co ? d >= ci && (d < co || d === ci) : d === ci;
                    const isEdge = d === ci || d === co;
                    return (
                      <button key={d} type="button" disabled={past} onClick={() => pickDay(d)} data-day={d} data-free={f ?? ''}
                        aria-label={`${fmtDay(d)}: ${past ? '' : full ? t.stayFull : t.stayFree}`} aria-pressed={!!isEdge}
                        className={cn('relative aspect-square max-h-12 w-full rounded-lg text-sm font-semibold transition',
                          past ? 'cursor-default text-ink-300' : full ? 'bg-ember-50 text-ember-700/70 line-through decoration-ember-400' : 'bg-white text-forest-900 ring-1 ring-forest-100 hover:ring-forest-400',
                          inRange && !isEdge && 'bg-forest-100 text-forest-950 ring-forest-200', isEdge && 'bg-forest-800 text-white ring-forest-800 hover:bg-forest-800')}>
                        {n(i + 1)}
                        {!past && !full && f !== undefined && lines.length === 1 && f <= 2 && lines[0].room.units > 1 ? <span className="absolute inset-x-0 bottom-0.5 text-[9px] font-medium leading-none opacity-80">{t.stayLeft.replace('{n}', n(f))}</span> : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
        <p className="mt-3 flex flex-wrap items-center gap-4 text-xs text-ink-500">
          <span className="inline-flex items-center gap-1"><i className="size-3 rounded-sm bg-white ring-1 ring-forest-200" />{t.stayFree}</span>
          <span className="inline-flex items-center gap-1"><i className="size-3 rounded-sm bg-ember-50 ring-1 ring-ember-200" />{t.stayFull}</span>
          {ci ? <button type="button" className="font-semibold text-forest-800 underline" onClick={() => { setCi(null); setCo(null); }}>{t.stayChange}</button> : null}
        </p>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_23rem]">
        {/* Rooms */}
        <div className="min-w-0">
          {boat ? (
            <div className="mb-10">
              <BoatLayout decks={boat.decks} rooms={rooms} locale={locale} t={t} hasDates={nights.length > 0} dayTrip={dayTrip} freeFor={freeFor} qty={qty}
                onPick={setRoom} onView={setView} lockedKind={perPersonPicked} shareRoomId={share?.roomId ?? null} money={money} />
            </div>
          ) : null}
          <h3 id="cabins" className="scroll-mt-40 text-xl font-bold text-forest-950">{boat ? t.hbCabinDetails : t.stayRoomsTitle}</h3>
          <p className="text-sm text-ink-600">{nights.length ? t.stayRoomsHint : t.stayDatesFirst}</p>
          {common?.pricing ? <div className="mt-4 rounded-2xl border border-sand-200 bg-white p-4" data-testid="common-rates"><PersonRates p={common.pricing} t={t} locale={locale} money={money} maxGuests={common.max_guests} compact /></div> : null}
          <ul className="mt-4 space-y-4">
            {rooms.map((r) => {
              const imgs = (r.media || []).filter((m) => m.type === 'image');
              const hasVideo = (r.media || []).some((m) => m.type === 'video' && parseVideo(m.url));
              const max = freeFor(r);
              const q = qty[r.id] || 0;
              const ams = (en ? r.amenities_en : r.amenities_bn) || [];
              const bed = en ? r.bed_en : r.bed_bn;
              const note = en ? r.note_en : r.note_bn;
              const soldOut = nights.length > 0 && max === 0;
              return (
                <li key={r.id} data-room={r.id} data-testid="stay-room"
                  className={cn('group/room overflow-hidden rounded-2xl border bg-white transition hover:shadow-[0_14px_40px_-22px_rgba(18,21,48,.45)]', q ? 'border-forest-600 shadow-[0_0_0_3px_rgba(39,44,87,.12)]' : 'border-sand-200', soldOut && 'opacity-70')}>
                  <div className="flex flex-col sm:flex-row">
                    <button type="button" onClick={() => setView(r.id)} className="relative aspect-[16/10] shrink-0 overflow-hidden bg-sand-100 text-left sm:aspect-auto sm:min-h-52 sm:w-64 md:w-72" aria-label={`${t.stayViewRoom}: ${name(r)}`} data-testid="room-photo">
                      {imgs[0] ? <CImage src={imgs[0].url} alt={name(r)} fill sizes="(min-width:640px) 290px, 100vw" className="object-cover transition duration-500 group-hover/room:scale-105" />
                        : <span className="absolute inset-0 grid place-items-center text-forest-300"><BedDouble className="size-10" /></span>}
                      <span className="absolute bottom-2 left-2 flex gap-1.5">
                        {imgs.length ? <span className="inline-flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur"><Images className="size-3.5" />{n(imgs.length)}</span> : null}
                        {hasVideo ? <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-xs font-bold text-ember-700"><Play className="size-3 fill-current" />{t.stayVideo}</span> : null}
                      </span>
                    </button>
                    <div className="flex min-w-0 flex-1 flex-col gap-2.5 p-4 sm:p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <button type="button" onClick={() => setView(r.id)} className="text-left text-lg font-bold leading-snug text-forest-950 underline-offset-4 hover:text-forest-700 hover:underline" data-testid="room-name">{name(r)}</button>
                          <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-ink-600">
                            {bed ? <span className="inline-flex items-center gap-1"><BedDouble aria-hidden className="size-3.5 text-forest-700" />{bed}</span> : null}
                            {r.max_guests ? <span className="inline-flex items-center gap-1"><Users aria-hidden className="size-3.5 text-forest-700" />{t.stayMaxGuests.replace('{n}', n(r.max_guests))}</span> : null}
                          </p>
                        </div>
                        {r.pricing ? <p className="text-right"><span className="block text-[11px] text-ink-500">{t.stayFrom}</span><b className="whitespace-nowrap text-xl text-ember-700" data-testid="room-from">{money(lowestOf(r.pricing))}</b><span className="block text-[11px] text-ink-500">{t.ppPerPerson} · {dayTrip ? t.perDay : t.ppPerNight}</span>{dayLine(r)}</p>
                          : <p className="whitespace-nowrap text-right"><b className="text-xl text-ember-700">{money(r.price)}</b><span className="block text-[11px] text-ink-500">{dayTrip ? t.perDay : t.perNight}</span>{dayLine(r)}</p>}
                      </div>
                      {note ? <p className="text-sm text-ink-700">{note}</p> : null}
                      {r.pricing && rateKey(r) !== commonKey ? <PersonRates p={r.pricing} t={t} locale={locale} money={money} maxGuests={r.max_guests} compact /> : null}
                      {ams.length ? (
                        <ul className="flex flex-wrap gap-1.5">
                          {ams.slice(0, 4).map((a) => { const I = amenityIcon(a); return <li key={a} className="inline-flex items-center gap-1 rounded-full bg-forest-50 px-2.5 py-1 text-xs text-forest-800"><I aria-hidden className="size-3.5" />{a}</li>; })}
                          {ams.length > 4 ? <li><button type="button" onClick={() => setView(r.id)} className="rounded-full bg-sand-100 px-2.5 py-1 text-xs font-semibold text-ink-700 hover:bg-sand-200">+{n(ams.length - 4)}</button></li> : null}
                        </ul>
                      ) : null}
                      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-1">
                        <span className="flex items-center gap-3 text-xs font-semibold">
                          {nights.length ? (max > 0 ? <span className="text-forest-700">{r.units > 1 ? t.stayLeft.replace('{n}', n(max)) : t.stayFree}</span> : <span className="text-ember-700">{t.stayNotFree}</span>) : null}
                          <button type="button" onClick={() => setView(r.id)} className="text-forest-800 underline underline-offset-2 hover:text-forest-600">{t.stayViewRoom}</button>
                        </span>
                        {q ? (
                          <div className="inline-flex items-center rounded-full bg-forest-800 text-white shadow-sm">
                            <button type="button" onClick={() => setRoom(r, q - 1)} className="grid size-9 place-items-center rounded-full hover:bg-forest-700" aria-label={`− ${name(r)}`}><Minus className="size-4" /></button>
                            <span className="min-w-8 text-center font-bold" data-testid="stay-qty" aria-live="polite">{n(q)}</span>
                            <button type="button" onClick={() => setRoom(r, q + 1)} disabled={q >= max} className="grid size-9 place-items-center rounded-full hover:bg-forest-700 disabled:opacity-40" aria-label={`+ ${name(r)}`}><Plus className="size-4" /></button>
                          </div>
                        ) : (
                          <button type="button" onClick={() => setRoom(r, 1)} disabled={soldOut || (perPersonPicked !== null && perPersonPicked !== !!r.pricing)} title={perPersonPicked !== null && perPersonPicked !== !!r.pricing ? t.mixedPricing : undefined} aria-label={`${t.stayAdd} ${name(r)}`}
                            className="inline-flex items-center gap-1.5 rounded-full border-2 border-forest-700 px-4 py-1.5 text-sm font-bold text-forest-800 hover:bg-forest-700 hover:text-white disabled:border-sand-300 disabled:text-ink-400 disabled:hover:bg-transparent">
                            <Plus className="size-4" />{t.stayAdd}
                          </button>
                        )}
                      </div>
                      {r.pricing?.share ? (
                        <div className={cn('mt-1 rounded-xl border-2 border-dashed p-3', share?.roomId === r.id ? 'border-forest-600 bg-forest-50' : 'border-sand-200')} data-testid="share-box">
                          <p className="text-sm font-bold text-forest-950">{t.shareTitle}</p>
                          <p className="text-xs text-ink-600">{t.shareIntro.replace('{price}', money(r.pricing.share.price))}</p>
                          <div className="mt-2 flex flex-wrap gap-2">
                            {r.pricing.share.kinds.map((k) => {
                              const left = seatsFor(r.id, k);
                              const on = share?.roomId === r.id && share.kind === k;
                              const short = left !== undefined && left < seatsNeeded;
                              return (
                                <button key={k} type="button" onClick={() => pickShare(r, k)} aria-pressed={on} data-testid={`share-${k}`}
                                  className={cn('rounded-full px-3.5 py-1.5 text-left text-xs font-bold ring-1 transition', on ? 'bg-forest-800 text-white ring-forest-800' : short ? 'bg-white text-ink-400 ring-sand-200' : 'bg-white text-forest-900 ring-forest-200 hover:ring-forest-500')}>
                                  {t[KIND_KEY[k]]}{left !== undefined ? <span className="ml-1 font-medium opacity-80">· {t.shareSeatsLeft.replace('{n}', n(left))}</span> : null}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Your stay */}
        <div ref={asideRef} className="scroll-mt-28">
          <div className="rounded-3xl border border-sand-200 bg-white shadow-[0_14px_40px_-22px_rgba(18,21,48,.45)] lg:sticky lg:top-36 xl:top-40">
            <div className="border-b border-sand-200 p-5" data-testid="stay-summary">
              <p className="text-lg font-bold text-forest-950">{t.stayYourStay}</p>
              <p className="mt-1 text-sm text-ink-600">{ci && co ? `${dayTrip ? fmtDay(ci) : `${fmtDay(ci)} → ${fmtDay(co)}`} · ${nightsText}` : <button type="button" className="font-semibold text-forest-800 underline" onClick={() => { setCalOpen(true); document.getElementById('availability')?.scrollIntoView({ behavior: 'smooth' }); }}>{t.stayEditDates}</button>}</p>
              <p className="text-sm text-ink-600">{guestText}</p>
              {share && shareRoom && shareQuote ? (
                <div data-testid="share-summary">
                  <p className="mt-3 text-sm font-semibold text-forest-800">{t.shareChosen.replace('{kind}', t[KIND_KEY[share.kind]])}</p>
                  <div className="mt-2 flex items-center justify-between gap-2 py-2 text-sm">
                    <span className="min-w-0"><b className="text-forest-950">{name(shareRoom)}</b> <span className="text-ink-500">· {t.shareSeats.replace('{n}', n(seatsNeeded))}</span>
                      <span className="block text-xs text-ink-500">{t.ppEach.replace('{price}', money(shareQuote.rate)).replace('{n}', n(shareQuote.payAdults))}{shareQuote.kids ? ` + ${t.ppChildLine.replace('{n}', n(shareQuote.kids)).replace('{price}', money(shareQuote.childPrice))}` : ''}{nights.length ? ` × ${nightsText}` : ''}</span>
                      {infants ? <span className="block text-xs text-ink-500">{t.ppInfantLine.replace('{n}', n(infants))}</span> : null}</span>
                    <button type="button" onClick={() => setShare(null)} className="grid size-8 shrink-0 place-items-center rounded-full text-ink-400 hover:bg-ember-50 hover:text-ember-700" aria-label={t.shareLeave}><Trash2 className="size-4" /></button>
                  </div>
                  {nights.length ? (
                    <div className="mt-2 flex items-center justify-between border-t border-sand-200 pt-3">
                      <span className="font-semibold text-forest-950">{t.total}</span>
                      <b className="text-2xl text-ember-700" data-testid="stay-total">{money(total)}</b>
                    </div>
                  ) : null}
                  {nights.length && !shareFits ? <p role="alert" className="mt-2 text-xs font-semibold text-ember-700">{t.shareNoSeats}</p> : null}
                </div>
              ) : lines.length ? (
                <>
                  <p className="mt-3 text-sm font-semibold text-forest-800">{t.staySelected.replace('{n}', n(unitsChosen))}</p>
                  <ul className="mt-2 divide-y divide-sand-100">
                    {lines.map((l) => (
                      <li key={l.room.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                        <span className="min-w-0"><b className="text-forest-950">{name(l.room)}</b> <span className="text-ink-500">× {n(l.n)}</span>
                          <span className="block text-xs text-ink-500">{personQuote
                            ? personQuote.units.filter((u) => u.roomId === l.room.id).map((u) => t.ppEach.replace('{price}', money(u.rate)).replace('{n}', n(u.billed))).join(' + ')
                            : `${money(l.room.price)} × ${n(l.n)}`}{nights.length ? ` × ${nightsText}` : ''}</span></span>
                        <span className="flex items-center gap-1">
                          {nights.length ? <span className="whitespace-nowrap font-semibold text-ink-800">{money(lineNight(l.room.id, l.n, l.room.price) * nights.length)}</span> : null}
                          <button type="button" onClick={() => setRoom(l.room, 0)} className="grid size-8 place-items-center rounded-full text-ink-400 hover:bg-ember-50 hover:text-ember-700" aria-label={`${t.stayRemove} ${name(l.room)}`}><Trash2 className="size-4" /></button>
                        </span>
                      </li>
                    ))}
                  </ul>
                  {personQuote?.kids ? <p className="flex justify-between gap-2 py-1 text-xs text-ink-600"><span>{t.ppChildLine.replace('{n}', n(personQuote.kids)).replace('{price}', money(childPrice))}{nights.length ? ` × ${nightsText}` : ''}</span>{nights.length ? <b className="text-ink-800">{money(personQuote.childPerNight * nights.length)}</b> : null}</p> : null}
                  {personQuote && infants ? <p className="py-1 text-xs text-ink-600">{t.ppInfantLine.replace('{n}', n(infants))}</p> : null}
                  {nights.length ? (
                    <div className="mt-2 flex items-center justify-between border-t border-sand-200 pt-3">
                      <span className="font-semibold text-forest-950">{t.total}</span>
                      <b className="text-2xl text-ember-700" data-testid="stay-total">{money(total)}</b>
                    </div>
                  ) : null}
                  {capacity ? <p className={cn('mt-2 text-xs', guestsOk ? 'text-ink-500' : 'font-semibold text-ember-700')} role={guestsOk ? undefined : 'alert'}>{guestsOk ? t.stayCapacity.replace('{n}', n(capacity)) : t.tooManyGuests}</p> : null}
                </>
              ) : <p className="mt-3 rounded-xl bg-sand-50 px-3 py-3 text-sm text-ink-600">{t.stayNoRoomsYet}</p>}
            </div>

            <div className="p-5">
              {lines.length && nights.length && !allFit ? <p role="alert" className="rounded-xl bg-ember-50 px-4 py-3 text-sm font-semibold text-ember-800">{t.stayNotFree}</p> : null}
              {allFit ? (
                <form data-testid="stay-form" noValidate
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const d = await submit(e.currentTarget, { ...(share ? { share: { room_id: share.roomId, kind: share.kind } } : { rooms: lines.map((l) => ({ room_id: l.room.id, qty: l.n })) }), check_in: ci, check_out: co, adults, children, infants: policy ? infants : 0, locale });
                    if (d?.url) router.push(d.url as string);
                  }}>
                  <Honeypot />
                  <p className="font-semibold text-forest-950">{t.stayYourDetails}</p>
                  <div className="mt-2 grid gap-3">
                    <Field label={t.name} htmlFor="st-name" error={fe('name')}><input id="st-name" name="name" className={inputCls(fe('name'))} autoComplete="name" required minLength={2} maxLength={120} /></Field>
                    <Field label={t.mobileWa} htmlFor="st-phone" error={fe('phone')}><input id="st-phone" name="phone" type="tel" inputMode="tel" className={inputCls(fe('phone'))} autoComplete="tel" required placeholder="01XXXXXXXXX" /></Field>
                    <Field label={t.emailOptional} htmlFor="st-email" error={fe('email')}><input id="st-email" name="email" type="email" className={inputCls(fe('email'))} autoComplete="email" /></Field>
                  </div>
                  {['check_in', 'check_out', 'adults', 'rooms'].map((k) => fe(k) ? <p key={k} role="alert" className="mt-3 text-sm text-ember-700">{fe(k)}</p> : null)}
                  {state.status === 'error' && !state.fields ? <p role="alert" className="mt-3 text-sm text-ember-700">{(t as Record<string, string>)[state.error || ''] || t.serverError}</p> : null}
                  <button className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full bg-ember-600 px-6 py-3.5 text-base font-bold text-white shadow-lg shadow-ember-600/25 transition hover:bg-ember-700 disabled:opacity-60" disabled={state.status === 'sending' || !guestsOk}>
                    {state.status === 'sending' ? <Loader2 className="size-5 animate-spin" /> : <Lock className="size-4" />}{t.stayBook} · {money(total)}
                  </button>
                  <p className="mt-3 flex gap-2 text-xs text-ink-600"><Lock aria-hidden className="mt-0.5 size-3.5 shrink-0 text-forest-700" />{t.stayHoldNote.replace('{min}', n(holdMinutes))}</p>
                </form>
              ) : (
                <button type="button" disabled={!lines.length && !share}
                  onClick={() => { setCalOpen(true); document.getElementById('availability')?.scrollIntoView({ behavior: 'smooth' }); }}
                  className={cn('w-full rounded-full px-6 py-3 text-sm font-bold', (lines.length || share) && !nights.length ? 'bg-forest-800 text-white hover:bg-forest-700' : 'bg-sand-100 text-ink-400')}>
                  {(lines.length || share) && !nights.length ? t.stayEditDates : t.stayBook}
                </button>
              )}
              <p className="mt-3 flex gap-2 text-xs text-ink-500"><ShieldCheck aria-hidden className="mt-0.5 size-3.5 shrink-0 text-forest-700" />{t.stayPayNote}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile: total + jump to the booking card */}
      {lines.length || share ? (
        <div className="fixed inset-x-0 bottom-0 z-40 flex items-center gap-3 border-t border-sand-200 bg-white/95 px-4 py-3 shadow-[0_-8px_30px_-12px_rgba(0,0,0,.25)] backdrop-blur lg:hidden">
          <p className="min-w-0 flex-1 text-sm leading-tight"><b className="block text-forest-950">{t.staySelected.replace('{n}', n(unitsChosen))}</b>
            <span className="text-ember-700">{nights.length ? <b className="text-base">{money(total)}</b> : t.stayPickIn}</span></p>
          <button type="button" onClick={() => asideRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })} className="rounded-full bg-ember-600 px-5 py-2.5 text-sm font-bold text-white">{t.stayContinue}</button>
        </div>
      ) : null}

      <RoomDialog room={viewing} onClose={() => setView(null)} locale={locale} t={t} nights={nights.length} dayTrip={dayTrip}
        free={viewing ? freeFor(viewing) : 0} qty={viewing ? qty[viewing.id] || 0 : 0} onQty={(v) => viewing && setRoom(viewing, v)} money={money} />
    </section>
  );
}
