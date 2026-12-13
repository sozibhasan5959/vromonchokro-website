'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { BedDouble, CalendarCheck2, ChevronLeft, ChevronRight, Loader2, Lock, Users } from 'lucide-react';
import { Field, inputCls } from './fields';
import { Honeypot, useFormSubmit } from './useFormSubmit';
import { cn } from '@/lib/cn';
import { digits, formatMoney, type Locale } from '@/lib/i18n';
import type { Dict } from '@/lib/dictionary';

type Room = { id: number; name_bn: string; name_en: string; note_bn: string | null; note_en: string | null; units: number; max_guests: number | null; price: number; free: number[] };
type Payload = { from: string; today: string; updated: string | null; connected: boolean; rooms: Room[] };

const addDays = (day: string, n: number) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const addMonths = (ym: string, n: number) => { const d = new Date(`${ym}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };
const nightsBetween = (a: string, b: string) => { const out: string[] = []; for (let d = a; d < b && out.length < 60; d = addDays(d, 1)) out.push(d); return out; };

/**
 * Live room calendar on a resort / houseboat page: pick dates, see free rooms, book and pay online.
 * The server re-checks everything (dates, price, the partner sheet) when the guest books and again before payment.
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
  const [roomId, setRoomId] = useState<number | null>(null);
  const [ci, setCi] = useState<string | null>(null);
  const [co, setCo] = useState<string | null>(null);
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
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
      if (!m) setMonth(d.from.slice(0, 7));
    } catch { setFailed(true); }
    setLoading(false);
  }, [slug]);

  useEffect(() => { void load(); }, [load]);

  const room = rooms.find((r) => r.id === roomId) || null;
  const nights = ci && co ? nightsBetween(ci, co) : [];
  /** Free units of a room on a day; undefined = not loaded yet. */
  const freeOn = (id: number, d: string) => free[id]?.[d];
  const dayFree = (d: string) => (room ? freeOn(room.id, d) : rooms.reduce<number | undefined>((s, r) => { const n = freeOn(r.id, d); return n === undefined ? s : (s || 0) + n; }, undefined));
  const roomFits = (r: Room) => nights.length > 0 && nights.every((d) => (freeOn(r.id, d) ?? 1) > 0);
  const okForRoom = room && nights.length ? roomFits(room) : false;
  const guestsOk = !room?.max_guests || adults + children <= room.max_guests;
  const total = room && nights.length ? room.price * nights.length : 0;
  const money = (n: number) => formatMoney(n, 'BDT', locale);
  const name = (r: { name_bn: string; name_en: string }) => (en ? r.name_en : r.name_bn) || r.name_bn;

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

  const months = month ? [month, addMonths(month, 1)] : [];
  const fmtMonth = (ym: string) => new Date(`${ym}-01T00:00:00Z`).toLocaleDateString(en ? 'en-GB' : 'bn-BD', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const fmtDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString(en ? 'en-GB' : 'bn-BD', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const weekdays = useMemo(() => Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2026, 0, 3 + i)).toLocaleDateString(en ? 'en-GB' : 'bn-BD', { weekday: 'narrow', timeZone: 'UTC' })), [en]);
  const fe = (k: string) => (state.fields?.[k] ? (t as Record<string, string>)[state.fields[k]] || t.required : undefined);

  if (!loading && !failed && !rooms.length) return null;

  return (
    <section id="availability" className="scroll-mt-28 rounded-2xl border border-sand-200 bg-white p-5 sm:p-6" data-testid="stay-booker">
      <h2 className="flex items-center gap-2 text-xl font-bold text-forest-950"><CalendarCheck2 aria-hidden className="size-6 text-ember-600" />{t.stayTitle}</h2>
      <p className="mt-1 text-ink-700">{t.stayIntro}</p>
      {updated ? <p className="mt-1 text-xs text-ink-500" data-testid="stay-updated">{t.stayUpdated.replace('{time}', digits(updated.slice(0, 16), locale))}</p> : null}
      {failed ? <p role="alert" className="mt-4 rounded-md bg-ember-50 px-4 py-3 text-sm text-ember-800">{t.serverError} <button type="button" className="font-semibold underline" onClick={() => load(month || undefined)}>↻</button></p> : null}

      {/* Rooms */}
      <div className="mt-5 grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label={t.staySelectRoom}>
        {rooms.map((r) => {
          const fits = nights.length ? roomFits(r) : null;
          const on = r.id === roomId;
          return (
            <button key={r.id} type="button" role="radio" aria-checked={on} onClick={() => setRoomId(on ? null : r.id)} data-room={r.id}
              className={cn('flex flex-col items-start rounded-xl border-2 px-4 py-3 text-left transition', on ? 'border-forest-700 bg-forest-50' : 'border-sand-200 hover:border-forest-400', fits === false && 'opacity-60')}>
              <span className="flex w-full items-start justify-between gap-2">
                <span className="flex items-center gap-2 font-bold text-forest-950"><BedDouble aria-hidden className="size-4 text-forest-700" />{name(r)}</span>
                <span className="whitespace-nowrap text-right font-bold text-ember-700">{money(r.price)}<span className="block text-[11px] font-normal text-ink-500">{t.perNight}</span></span>
              </span>
              {(en ? r.note_en : r.note_bn) ? <span className="mt-0.5 text-sm text-ink-700">{en ? r.note_en : r.note_bn}</span> : null}
              <span className="mt-1 flex flex-wrap gap-x-3 text-xs text-ink-500">
                {r.max_guests ? <span className="inline-flex items-center gap-1"><Users aria-hidden className="size-3.5" />{t.stayMaxGuests.replace('{n}', digits(r.max_guests, locale))}</span> : null}
                {fits === true ? <span className="font-semibold text-forest-700">{t.stayFree}</span> : fits === false ? <span className="font-semibold text-ember-700">{t.stayNotFree}</span> : null}
              </span>
            </button>
          );
        })}
      </div>

      {/* Calendar */}
      <div className="mt-6">
        <div className="mb-3 flex items-center justify-between gap-2">
          <button type="button" aria-label={t.stayPrevMonth} className="grid size-9 place-items-center rounded-full border border-sand-300 hover:bg-sand-100 disabled:opacity-30" disabled={!month || month <= today.slice(0, 7)} onClick={() => goMonth(-1)}><ChevronLeft className="size-5" /></button>
          <p className="text-sm font-semibold text-forest-900" aria-live="polite">{!ci ? t.stayPickIn : !co ? t.stayPickOut : `${fmtDay(ci)} → ${fmtDay(co)} · ${t.stayNights.replace('{n}', digits(nights.length, locale))}`}</p>
          <button type="button" aria-label={t.stayNextMonth} className="grid size-9 place-items-center rounded-full border border-sand-300 hover:bg-sand-100" disabled={!month} onClick={() => goMonth(1)}><ChevronRight className="size-5" /></button>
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
                    const n = dayFree(d);
                    const full = !past && n === 0;
                    const inRange = ci && co ? d >= ci && d < co : d === ci;
                    const isEdge = d === ci || d === co;
                    return (
                      <button key={d} type="button" disabled={past} onClick={() => pickDay(d)} data-day={d} data-free={n ?? ''}
                        aria-label={`${fmtDay(d)}: ${past ? '' : full ? t.stayFull : t.stayFree}`} aria-pressed={!!isEdge}
                        className={cn('relative aspect-square rounded-md text-sm font-semibold transition',
                          past ? 'cursor-default text-ink-300' : full ? 'bg-ember-50 text-ember-700/70 line-through decoration-ember-400' : 'bg-forest-50 text-forest-900 hover:bg-forest-100',
                          inRange && !isEdge && 'bg-forest-200 text-forest-950', isEdge && 'bg-forest-800 text-white hover:bg-forest-800')}>
                        {digits(i + 1, locale)}
                        {!past && !full && n !== undefined && room && n <= 2 && room.units > 1 ? <span className="absolute inset-x-0 bottom-0.5 text-[9px] font-medium leading-none opacity-80">{t.stayLeft.replace('{n}', digits(n, locale))}</span> : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
        <p className="mt-3 flex flex-wrap gap-4 text-xs text-ink-500">
          <span className="inline-flex items-center gap-1"><i className="size-3 rounded-sm bg-forest-50 ring-1 ring-forest-200" />{t.stayFree}</span>
          <span className="inline-flex items-center gap-1"><i className="size-3 rounded-sm bg-ember-50 ring-1 ring-ember-200" />{t.stayFull}</span>
          {ci ? <button type="button" className="font-semibold text-forest-800 underline" onClick={() => { setCi(null); setCo(null); }}>{t.stayChange}</button> : null}
        </p>
      </div>

      {/* Book */}
      {room && nights.length ? (
        okForRoom ? (
          <form className="relative mt-6 rounded-xl bg-sand-50 p-4 sm:p-5" data-testid="stay-form" noValidate
            onSubmit={async (e) => {
              e.preventDefault();
              const d = await submit(e.currentTarget, { room_id: room.id, check_in: ci, check_out: co, adults, children, locale });
              if (d?.url) window.location.assign(d.url as string);
            }}>
            <Honeypot />
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-sand-200 pb-3">
              <div><p className="font-bold text-forest-950">{name(room)}</p><p className="text-sm text-ink-700">{fmtDay(ci!)} → {fmtDay(co!)} · {t.stayNights.replace('{n}', digits(nights.length, locale))}</p></div>
              <p className="text-right"><span className="block text-xs text-ink-500">{money(room.price)} × {digits(nights.length, locale)}</span><b className="text-xl text-ember-700" data-testid="stay-total">{money(total)}</b></p>
            </div>
            <p className="mt-4 font-semibold text-forest-950">{t.stayYourDetails}</p>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <Field label={t.adults} htmlFor="st-adults"><select id="st-adults" className={inputCls()} value={adults} onChange={(e) => setAdults(Number(e.target.value))}>{Array.from({ length: Math.max(1, room.max_guests || 10) }, (_, i) => <option key={i} value={i + 1}>{digits(i + 1, locale)}</option>)}</select></Field>
              <Field label={t.children} htmlFor="st-children"><select id="st-children" className={inputCls()} value={children} onChange={(e) => setChildren(Number(e.target.value))}>{Array.from({ length: 7 }, (_, i) => <option key={i} value={i}>{digits(i, locale)}</option>)}</select></Field>
              <Field label={t.name} htmlFor="st-name" error={fe('name')}><input id="st-name" name="name" className={inputCls(fe('name'))} autoComplete="name" required minLength={2} maxLength={120} /></Field>
              <Field label={t.mobile} htmlFor="st-phone" error={fe('phone')}><input id="st-phone" name="phone" type="tel" inputMode="tel" className={inputCls(fe('phone'))} autoComplete="tel" required placeholder="01XXXXXXXXX" /></Field>
              <Field label={t.emailOptional} htmlFor="st-email" error={fe('email')} className="sm:col-span-2"><input id="st-email" name="email" type="email" className={inputCls(fe('email'))} autoComplete="email" /></Field>
            </div>
            {!guestsOk ? <p role="alert" className="mt-3 text-sm text-ember-700">{t.tooManyGuests}</p> : null}
            {['check_in', 'check_out', 'adults'].map((k) => fe(k) ? <p key={k} role="alert" className="mt-3 text-sm text-ember-700">{fe(k)}</p> : null)}
            {state.status === 'error' && !state.fields ? <p role="alert" className="mt-3 text-sm text-ember-700">{(t as Record<string, string>)[state.error || ''] || t.serverError}</p> : null}
            <p className="mt-4 flex gap-2 text-xs text-ink-700"><Lock aria-hidden className="mt-0.5 size-3.5 shrink-0 text-forest-700" />{t.stayHoldNote.replace('{min}', digits(holdMinutes, locale))}</p>
            <button className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-md bg-ember-600 px-5 py-3 text-base font-bold text-white hover:bg-ember-700 disabled:opacity-60 sm:w-auto" disabled={state.status === 'sending' || !guestsOk}>
              {state.status === 'sending' ? <Loader2 className="size-5 animate-spin" /> : null}{t.stayBook} · {money(total)}
            </button>
          </form>
        ) : <p role="alert" className="mt-6 rounded-md bg-ember-50 px-4 py-3 text-sm font-semibold text-ember-800">{t.stayNotFree}</p>
      ) : null}
    </section>
  );
}
