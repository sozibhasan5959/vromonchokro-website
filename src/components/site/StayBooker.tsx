'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BedDouble, CalendarCheck2, Check, ChevronDown, ChevronLeft, ChevronRight, Images, Loader2, Lock, Minus, Play, Plus, Users } from 'lucide-react';
import { Field, inputCls } from './fields';
import { Honeypot, useFormSubmit } from './useFormSubmit';
import { LightboxDialog } from './Lightbox';
import { VideoPlayer } from './VideoPlayer';
import { CImage } from './CImage';
import { cn } from '@/lib/cn';
import { digits, formatMoney, type Locale } from '@/lib/i18n';
import { parseVideo } from '@/lib/video';
import { readTrip } from '@/lib/trip-prefill';
import type { Dict } from '@/lib/dictionary';

type Media = { type: 'image' | 'video'; url: string };
type Room = {
  id: number; name_bn: string; name_en: string; note_bn: string | null; note_en: string | null; units: number; max_guests: number | null; price: number; free: number[];
  bed_bn?: string | null; bed_en?: string | null; description_bn?: string | null; description_en?: string | null;
  amenities_bn?: string[]; amenities_en?: string[]; media?: Media[];
};
type Payload = { from: string; today: string; updated: string | null; connected: boolean; rooms: Room[] };

const addDays = (day: string, n: number) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const addMonths = (ym: string, n: number) => { const d = new Date(`${ym}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };
const nightsBetween = (a: string, b: string) => { const out: string[] = []; for (let d = a; d < b && out.length < 60; d = addDays(d, 1)) out.push(d); return out; };

/**
 * Rooms of a resort / houseboat with live availability: pick dates, add as many rooms of each type as needed, book and pay online.
 * The server re-checks everything (dates, prices, the partner sheet) when the guest books and again before payment.
 */
export function StayBooker({ slug, locale, t, holdMinutes }: { slug: string; locale: Locale; t: Dict; holdMinutes: number }) {
  const en = locale === 'en';
  const [month, setMonth] = useState<string | null>(null);
  const [today, setToday] = useState('');
  const [free, setFree] = useState<Record<number, Record<string, number>>>({});
  const [rooms, setRooms] = useState<Room[]>([]);
  const [updated, setUpdated] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [qty, setQty] = useState<Record<number, number>>({});
  const [ci, setCi] = useState<string | null>(null);
  const [co, setCo] = useState<string | null>(null);
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [shots, setShots] = useState<{ src: string; alt: string }[]>([]);
  const [shot, setShot] = useState<number | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const formRef = useRef<HTMLDivElement>(null);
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
      setMonth((cur) => cur || d.from.slice(0, 7));
    } catch { setFailed(true); }
    setLoading(false);
  }, [slug]);

  // Open on the date the guest already searched for (search bar or ?date=), so they are not asked twice.
  useEffect(() => {
    const trip = readTrip();
    if (trip.date) { setCi(trip.date); setCo(addDays(trip.date, 1)); setMonth(trip.date.slice(0, 7)); }
    if (trip.adults) setAdults(trip.adults);
    if (trip.children) setChildren(trip.children);
    void load(trip.date ? trip.date.slice(0, 7) : undefined);
  }, [load]);

  const nights = ci && co ? nightsBetween(ci, co) : [];
  /** Free units of a room on a day; undefined = not loaded yet. */
  const freeOn = (id: number, d: string) => free[id]?.[d];
  /** Units of a room free on every night of the stay (all units when no dates yet). */
  const freeFor = (r: Room) => (nights.length ? Math.min(...nights.map((d) => freeOn(r.id, d) ?? r.units)) : r.units);
  const lines = rooms.filter((r) => (qty[r.id] || 0) > 0).map((r) => ({ room: r, n: qty[r.id] }));
  const unitsChosen = lines.reduce((s, l) => s + l.n, 0);
  /** Calendar number: how many stays of the current choice fit that day (or all free units when nothing is chosen). */
  const dayFree = (d: string) => {
    if (lines.length) {
      let m: number | undefined;
      for (const l of lines) { const n = freeOn(l.room.id, d); if (n === undefined) return undefined; const k = Math.floor(n / l.n); m = m === undefined ? k : Math.min(m, k); }
      return m;
    }
    return rooms.reduce<number | undefined>((s, r) => { const n = freeOn(r.id, d); return n === undefined ? s : (s || 0) + n; }, undefined);
  };
  const allFit = nights.length > 0 && lines.length > 0 && lines.every((l) => freeFor(l.room) >= l.n);
  const capacity = lines.length && lines.every((l) => l.room.max_guests) ? lines.reduce((s, l) => s + (l.room.max_guests || 0) * l.n, 0) : null;
  const guestsOk = !capacity || adults + children <= capacity;
  const perNight = lines.reduce((s, l) => s + l.room.price * l.n, 0);
  const total = perNight * nights.length;
  const money = (n: number) => formatMoney(n, 'BDT', locale);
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
    setQty((q) => ({ ...q, [r.id]: Math.max(0, Math.min(n, freeFor(r))) }));
  }

  function pickDay(d: string) {
    if (d < today) return;
    if (!ci || (ci && co) || d <= ci) { setCi(d); setCo(null); return; }
    setCo(d);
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

  function gallery(r: Room, start = 0) {
    const imgs = (r.media || []).filter((m) => m.type === 'image').map((m, i) => ({ src: m.url, alt: `${name(r)} ${i + 1}` }));
    if (!imgs.length) return;
    setShots(imgs); setShot(start);
  }

  const months = month ? [month, addMonths(month, 1)] : [];
  const fmtMonth = (ym: string) => new Date(`${ym}-01T00:00:00Z`).toLocaleDateString(en ? 'en-GB' : 'bn-BD', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const fmtDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString(en ? 'en-GB' : 'bn-BD', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const weekdays = useMemo(() => Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2026, 0, 3 + i)).toLocaleDateString(en ? 'en-GB' : 'bn-BD', { weekday: 'narrow', timeZone: 'UTC' })), [en]);
  const fe = (k: string) => (state.fields?.[k] ? (t as Record<string, string>)[state.fields[k]] || t.required : undefined);
  const n = (x: number) => digits(x, locale);

  if (!loading && !failed && !rooms.length) return null;

  return (
    <section id="availability" className="scroll-mt-28 overflow-hidden rounded-3xl border border-forest-100 bg-white shadow-[0_10px_40px_-20px_rgba(7,31,23,.35)]" data-testid="stay-booker">
      {/* Header + dates */}
      <div className="bg-gradient-to-br from-forest-900 via-forest-800 to-forest-700 p-5 text-white sm:p-7">
        <h2 className="flex items-center gap-2 text-xl font-bold sm:text-2xl"><CalendarCheck2 aria-hidden className="size-6 text-ember-300" />{t.stayTitle}</h2>
        <p className="mt-1 max-w-2xl text-sm text-white/80">{t.stayIntro}</p>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
          <a href="#stay-calendar" className="rounded-xl bg-white/10 px-4 py-2.5 ring-1 ring-white/15 hover:bg-white/15">
            <span className="block text-[11px] uppercase tracking-wide text-white/60">{t.stayCheckInLabel}</span>
            <b className="text-sm sm:text-base">{ci ? fmtDay(ci) : '—'}</b>
          </a>
          <a href="#stay-calendar" className="rounded-xl bg-white/10 px-4 py-2.5 ring-1 ring-white/15 hover:bg-white/15">
            <span className="block text-[11px] uppercase tracking-wide text-white/60">{t.stayCheckOutLabel}</span>
            <b className="text-sm sm:text-base">{co ? fmtDay(co) : '—'}</b>
          </a>
          <div className="col-span-2 rounded-xl bg-white/10 px-4 py-2.5 ring-1 ring-white/15 sm:col-span-1">
            <span className="block text-[11px] uppercase tracking-wide text-white/60">{t.stayNights.replace('{n}', '').trim() || t.stayNights}</span>
            <b className="text-sm sm:text-base">{nights.length ? t.stayNights.replace('{n}', n(nights.length)) : '—'}</b>
          </div>
        </div>
        {updated ? <p className="mt-3 text-xs text-white/60" data-testid="stay-updated">{t.stayUpdated.replace('{time}', digits(updated.slice(0, 16), locale))}</p> : null}
      </div>

      <div className="p-4 sm:p-6">
        {failed ? <p role="alert" className="mb-4 rounded-xl bg-ember-50 px-4 py-3 text-sm text-ember-800">{t.serverError} <button type="button" className="font-semibold underline" onClick={() => load(month || undefined)}>↻</button></p> : null}

        {/* Calendar */}
        <div id="stay-calendar" className="scroll-mt-28 rounded-2xl bg-sand-50 p-3 sm:p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <button type="button" aria-label={t.stayPrevMonth} className="grid size-9 place-items-center rounded-full bg-white shadow-sm ring-1 ring-sand-200 hover:bg-sand-100 disabled:opacity-30" disabled={!month || month <= today.slice(0, 7)} onClick={() => goMonth(-1)}><ChevronLeft className="size-5" /></button>
            <p className="text-center text-sm font-semibold text-forest-900" aria-live="polite">{!ci ? t.stayPickIn : !co ? t.stayPickOut : `${fmtDay(ci)} → ${fmtDay(co)} · ${t.stayNights.replace('{n}', n(nights.length))}`}</p>
            <button type="button" aria-label={t.stayNextMonth} className="grid size-9 place-items-center rounded-full bg-white shadow-sm ring-1 ring-sand-200 hover:bg-sand-100" disabled={!month} onClick={() => goMonth(1)}><ChevronRight className="size-5" /></button>
          </div>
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
                      const inRange = ci && co ? d >= ci && d < co : d === ci;
                      const isEdge = d === ci || d === co;
                      return (
                        <button key={d} type="button" disabled={past} onClick={() => pickDay(d)} data-day={d} data-free={f ?? ''}
                          aria-label={`${fmtDay(d)}: ${past ? '' : full ? t.stayFull : t.stayFree}`} aria-pressed={!!isEdge}
                          className={cn('relative aspect-square rounded-lg text-sm font-semibold transition',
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

        {/* Rooms */}
        <div className="mt-6 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="text-lg font-bold text-forest-950">{t.stayRoomsTitle}</h3>
            <p className="text-sm text-ink-600">{nights.length ? t.stayRoomsHint : t.stayDatesFirst}</p>
          </div>
        </div>
        <ul className="mt-3 space-y-3">
          {rooms.map((r) => {
            const imgs = (r.media || []).filter((m) => m.type === 'image');
            const video = (r.media || []).map((m) => (m.type === 'video' ? parseVideo(m.url) : null)).find(Boolean) || null;
            const max = freeFor(r);
            const q = qty[r.id] || 0;
            const ams = (en ? r.amenities_en : r.amenities_bn) || [];
            const desc = en ? r.description_en : r.description_bn;
            const bed = en ? r.bed_en : r.bed_bn;
            const note = en ? r.note_en : r.note_bn;
            const expanded = open === r.id;
            const soldOut = nights.length > 0 && max === 0;
            return (
              <li key={r.id} data-room={r.id} data-testid="stay-room"
                className={cn('overflow-hidden rounded-2xl border bg-white transition', q ? 'border-forest-600 shadow-[0_0_0_3px_rgba(21,94,68,.12)]' : 'border-sand-200', soldOut && 'opacity-70')}>
                <div className="flex flex-col sm:flex-row">
                  {/* Photos */}
                  <div className="relative aspect-[16/10] shrink-0 bg-sand-100 sm:aspect-auto sm:w-56 md:w-64">
                    {imgs[0] ? (
                      <button type="button" onClick={() => gallery(r)} className="group absolute inset-0" aria-label={`${name(r)}: ${t.stayPhotos.replace('{n}', n(imgs.length))}`}>
                        <CImage src={imgs[0].url} alt={name(r)} fill sizes="(min-width:640px) 260px, 100vw" className="object-cover transition duration-500 group-hover:scale-105" />
                        {imgs.length > 1 ? <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur"><Images className="size-3.5" />{t.stayPhotos.replace('{n}', n(imgs.length))}</span> : null}
                      </button>
                    ) : <span className="absolute inset-0 grid place-items-center text-forest-300"><BedDouble className="size-10" /></span>}
                    {video ? <button type="button" onClick={() => setOpen(r.id)} className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-xs font-bold text-ember-700 shadow"><Play className="size-3.5 fill-current" />{t.stayVideo}</button> : null}
                  </div>
                  {/* Info */}
                  <div className="flex min-w-0 flex-1 flex-col gap-2 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-base font-bold text-forest-950 sm:text-lg">{name(r)}</p>
                        <p className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-ink-600">
                          {bed ? <span className="inline-flex items-center gap-1"><BedDouble aria-hidden className="size-3.5 text-forest-700" />{bed}</span> : null}
                          {r.max_guests ? <span className="inline-flex items-center gap-1"><Users aria-hidden className="size-3.5 text-forest-700" />{t.stayMaxGuests.replace('{n}', n(r.max_guests))}</span> : null}
                        </p>
                      </div>
                      <p className="whitespace-nowrap text-right"><b className="text-lg text-ember-700">{money(r.price)}</b><span className="block text-[11px] text-ink-500">{t.perNight}</span></p>
                    </div>
                    {note ? <p className="text-sm text-ink-700">{note}</p> : null}
                    {ams.length ? (
                      <ul className="flex flex-wrap gap-1.5">
                        {ams.slice(0, expanded ? ams.length : 4).map((a) => <li key={a} className="inline-flex items-center gap-1 rounded-full bg-forest-50 px-2.5 py-0.5 text-xs text-forest-800"><Check aria-hidden className="size-3" />{a}</li>)}
                        {!expanded && ams.length > 4 ? <li className="rounded-full bg-sand-100 px-2.5 py-0.5 text-xs text-ink-600">+{n(ams.length - 4)}</li> : null}
                      </ul>
                    ) : null}
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-1">
                      <span className="text-xs font-semibold">
                        {nights.length ? (max > 0 ? <span className="text-forest-700">{r.units > 1 ? t.stayLeft.replace('{n}', n(max)) : t.stayFree}</span> : <span className="text-ember-700">{t.stayNotFree}</span>) : null}
                        {desc || video || ams.length > 4 ? (
                          <button type="button" onClick={() => setOpen(expanded ? null : r.id)} aria-expanded={expanded} className={cn('inline-flex items-center gap-0.5 text-forest-800 underline-offset-2 hover:underline', nights.length && 'ml-3')}>
                            {expanded ? t.stayHideDetails : t.stayDetails}<ChevronDown className={cn('size-3.5 transition', expanded && 'rotate-180')} />
                          </button>
                        ) : null}
                      </span>
                      {q ? (
                        <div className="inline-flex items-center rounded-full bg-forest-800 text-white shadow-sm">
                          <button type="button" onClick={() => setRoom(r, q - 1)} className="grid size-9 place-items-center rounded-full hover:bg-forest-700" aria-label={`− ${name(r)}`}><Minus className="size-4" /></button>
                          <span className="min-w-8 text-center font-bold" data-testid="stay-qty" aria-live="polite">{n(q)}</span>
                          <button type="button" onClick={() => setRoom(r, q + 1)} disabled={q >= max} className="grid size-9 place-items-center rounded-full hover:bg-forest-700 disabled:opacity-40" aria-label={`+ ${name(r)}`}><Plus className="size-4" /></button>
                        </div>
                      ) : (
                        <button type="button" onClick={() => setRoom(r, 1)} disabled={soldOut} aria-label={`${t.stayAdd} ${name(r)}`}
                          className="inline-flex items-center gap-1.5 rounded-full border-2 border-forest-700 px-4 py-1.5 text-sm font-bold text-forest-800 hover:bg-forest-700 hover:text-white disabled:border-sand-300 disabled:text-ink-400 disabled:hover:bg-transparent">
                          <Plus className="size-4" />{t.stayAdd}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
                {expanded ? (
                  <div className="grid gap-4 border-t border-sand-200 bg-sand-50/60 p-4 md:grid-cols-2">
                    {video ? <VideoPlayer video={video} poster={imgs[0]?.url} title={name(r)} playLabel={t.stayVideo} className="aspect-video rounded-xl" /> : null}
                    <div className={cn(!video && 'md:col-span-2')}>
                      {desc ? <p className="whitespace-pre-line text-sm leading-relaxed text-ink-700">{desc}</p> : null}
                      {imgs.length > 1 ? (
                        <div className="mt-3 grid grid-cols-4 gap-1.5">
                          {imgs.slice(0, 8).map((m, i) => (
                            <button key={m.url} type="button" onClick={() => gallery(r, i)} className="relative aspect-square overflow-hidden rounded-lg" aria-label={`${name(r)} ${i + 1}`}>
                              <CImage src={m.url} alt="" fill sizes="120px" className="object-cover transition hover:scale-105" />
                              {i === 7 && imgs.length > 8 ? <span className="absolute inset-0 grid place-items-center bg-black/55 text-sm font-bold text-white">+{n(imgs.length - 8)}</span> : null}
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>

        {/* Summary bar */}
        {lines.length ? (
          <div className="sticky bottom-3 z-20 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-forest-950 px-4 py-3 text-white shadow-2xl" data-testid="stay-summary">
            <div className="min-w-0 text-sm">
              <b className="block">{t.staySelected.replace('{n}', n(unitsChosen))}</b>
              <span className="text-white/70">{nights.length ? `${money(perNight)} × ${t.stayNights.replace('{n}', n(nights.length))}` : t.stayPickIn}</span>
            </div>
            <div className="flex items-center gap-3">
              {nights.length ? <b className="text-xl text-ember-300">{money(total)}</b> : null}
              <button type="button" disabled={!allFit} onClick={() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                className="rounded-full bg-ember-500 px-5 py-2 text-sm font-bold text-white hover:bg-ember-600 disabled:opacity-50">{t.stayContinue}</button>
            </div>
          </div>
        ) : null}

        {/* Book */}
        <div ref={formRef} className="scroll-mt-28">
          {lines.length && nights.length ? (
            allFit ? (
              <form className="mt-6 rounded-2xl border border-forest-100 bg-gradient-to-b from-forest-50/70 to-white p-4 sm:p-6" data-testid="stay-form" noValidate
                onSubmit={async (e) => {
                  e.preventDefault();
                  const d = await submit(e.currentTarget, { rooms: lines.map((l) => ({ room_id: l.room.id, qty: l.n })), check_in: ci, check_out: co, adults, children, locale });
                  if (d?.url) window.location.assign(d.url as string);
                }}>
                <Honeypot />
                <ul className="divide-y divide-forest-100 rounded-xl bg-white px-4 ring-1 ring-forest-100">
                  {lines.map((l) => (
                    <li key={l.room.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <span className="min-w-0"><b className="text-forest-950">{name(l.room)}</b> <span className="text-ink-500">× {n(l.n)}</span></span>
                      <span className="whitespace-nowrap text-ink-700">{money(l.room.price * l.n * nights.length)}</span>
                    </li>
                  ))}
                  <li className="flex items-center justify-between gap-3 py-3">
                    <span className="text-sm text-ink-600">{fmtDay(ci!)} → {fmtDay(co!)} · {t.stayNights.replace('{n}', n(nights.length))}</span>
                    <b className="text-xl text-ember-700" data-testid="stay-total">{money(total)}</b>
                  </li>
                </ul>
                <p className="mt-5 font-semibold text-forest-950">{t.stayYourDetails}</p>
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  <Field label={t.name} htmlFor="st-name" error={fe('name')}><input id="st-name" name="name" className={inputCls(fe('name'))} autoComplete="name" required minLength={2} maxLength={120} /></Field>
                  <Field label={t.mobileWa} htmlFor="st-phone" error={fe('phone')}><input id="st-phone" name="phone" type="tel" inputMode="tel" className={inputCls(fe('phone'))} autoComplete="tel" required placeholder="01XXXXXXXXX" /></Field>
                  <Field label={t.adults} htmlFor="st-adults"><select id="st-adults" className={inputCls()} value={adults} onChange={(e) => setAdults(Number(e.target.value))}>{Array.from({ length: Math.max(adults, capacity || 20) }, (_, i) => <option key={i} value={i + 1}>{n(i + 1)}</option>)}</select></Field>
                  <Field label={t.children} htmlFor="st-children"><select id="st-children" className={inputCls()} value={children} onChange={(e) => setChildren(Number(e.target.value))}>{Array.from({ length: Math.max(children + 1, 11) }, (_, i) => <option key={i} value={i}>{n(i)}</option>)}</select></Field>
                  <Field label={t.emailOptional} htmlFor="st-email" error={fe('email')} className="sm:col-span-2"><input id="st-email" name="email" type="email" className={inputCls(fe('email'))} autoComplete="email" /></Field>
                </div>
                {capacity ? <p className={cn('mt-3 text-xs', guestsOk ? 'text-ink-500' : 'font-semibold text-ember-700')} role={guestsOk ? undefined : 'alert'}>{guestsOk ? t.stayCapacity.replace('{n}', n(capacity)) : t.tooManyGuests}</p> : null}
                {['check_in', 'check_out', 'adults', 'rooms'].map((k) => fe(k) ? <p key={k} role="alert" className="mt-3 text-sm text-ember-700">{fe(k)}</p> : null)}
                {state.status === 'error' && !state.fields ? <p role="alert" className="mt-3 text-sm text-ember-700">{(t as Record<string, string>)[state.error || ''] || t.serverError}</p> : null}
                <p className="mt-4 flex gap-2 text-xs text-ink-700"><Lock aria-hidden className="mt-0.5 size-3.5 shrink-0 text-forest-700" />{t.stayHoldNote.replace('{min}', n(holdMinutes))}</p>
                <button className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full bg-ember-600 px-6 py-3.5 text-base font-bold text-white shadow-lg shadow-ember-600/25 transition hover:bg-ember-700 disabled:opacity-60" disabled={state.status === 'sending' || !guestsOk}>
                  {state.status === 'sending' ? <Loader2 className="size-5 animate-spin" /> : <Lock className="size-4" />}{t.stayBook} · {money(total)}
                </button>
              </form>
            ) : <p role="alert" className="mt-6 rounded-xl bg-ember-50 px-4 py-3 text-sm font-semibold text-ember-800">{t.stayNotFree}</p>
          ) : null}
        </div>
      </div>
      <LightboxDialog shots={shots} index={shot} onIndex={setShot} />
    </section>
  );
}
