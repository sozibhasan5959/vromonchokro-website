'use client';

import { useState } from 'react';
import { Anchor, BedDouble, Check, Info, Lock, Ship, Users } from 'lucide-react';
import { cn } from '@/lib/cn';
import { digits, type Locale } from '@/lib/i18n';
import { layoutOf, type Deck } from '@/lib/boat-layout';
import type { Dict } from '@/lib/dictionary';
import type { StayRoom as Room } from './RoomDialog';
import { lowestOf } from './PersonRates';

type Props = {
  decks: Deck[]; rooms: Room[]; locale: Locale; t: Dict;
  /** Nights of the chosen stay (empty = no dates yet). */
  hasDates: boolean; dayTrip?: boolean;
  freeFor: (r: Room) => number; qty: Record<number, number>; onPick: (r: Room, n: number) => void; onView: (id: number) => void;
  /** Rooms priced per person and per night cannot be booked together: the other kind is locked once one is picked. */
  lockedKind: boolean | null; shareRoomId: number | null; money: (n: number) => string;
};

/**
 * The boat drawn deck by deck: the bow at the top, cabins left and right of the walkway, live status for the chosen dates.
 * Tapping a cabin adds it to the booking (the "Your stay" card does the rest); "Details" opens the cabin popup.
 */
export function BoatLayout({ decks, rooms, locale, t, hasDates, dayTrip, freeFor, qty, onPick, onView, lockedKind, shareRoomId, money }: Props) {
  const en = locale === 'en';
  const n = (x: number) => digits(x, locale);
  const plan = layoutOf(decks, rooms, { bn: t.hbMainDeck, en: 'Main deck' });
  const [tab, setTab] = useState(0);
  const deck = plan[Math.min(tab, plan.length - 1)];
  if (!deck) return null;
  const tx = (d: Deck, k: 'name' | 'note' | 'front' | 'back') => (en ? d[`${k}_en`] || d[`${k}_bn`] : d[`${k}_bn`] || d[`${k}_en`]);
  const roomName = (r: Room) => (en ? r.name_en : r.name_bn) || r.name_bn;
  const guests = deck.rooms.reduce((s, r) => s + (r.max_guests || 0) * r.units, 0);
  const cabins = deck.rooms.reduce((s, r) => s + r.units, 0);

  const tile = (r: Room) => {
    const q = qty[r.id] || 0;
    const max = freeFor(r);
    const booked = hasDates && max === 0;
    const locked = lockedKind !== null && lockedKind !== !!r.pricing;
    const badge = en ? r.badge_en || r.badge_bn : r.badge_bn || r.badge_en;
    const bed = en ? r.bed_en : r.bed_bn;
    const top = r.pricing ? [...r.pricing.rates].sort((a, b) => b.g - a.g) : [];
    const small = top.length > 1 ? top[top.length - 1] : null;
    const status = q ? 'selected' : booked ? 'booked' : hasDates ? 'free' : 'idle';
    const next = r.units > 1 ? (q < max ? q + 1 : 0) : q ? 0 : 1;
    return (
      <div key={r.id} data-testid="boat-cabin" data-room={r.id} data-status={status}
        className={cn('group/cab relative flex min-h-[8.5rem] flex-col rounded-2xl p-2.5 text-left ring-1 transition sm:p-3.5',
          status === 'selected' ? 'bg-ember-600/15 ring-2 ring-ember-500 shadow-[0_0_0_4px_rgba(237,28,36,.15)]'
            : status === 'booked' ? 'bg-white/[.03] ring-white/10 [background-image:repeating-linear-gradient(135deg,transparent_0_8px,rgba(255,255,255,.04)_8px_16px)]'
              : 'bg-white/[.06] ring-white/15 hover:bg-white/[.1] hover:ring-white/40')}>
        <button type="button" disabled={booked || locked} onClick={() => onPick(r, next)} aria-pressed={q > 0}
          aria-label={`${roomName(r)}${r.room_no ? ` ${r.room_no}` : ''}: ${status === 'booked' ? t.hbBooked : q ? t.hbSelected : t.stayAdd}`}
          title={locked ? t.mixedPricing : undefined}
          className="absolute inset-0 z-0 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ember-400 disabled:cursor-not-allowed" />
        <div className="pointer-events-none relative flex items-start justify-between gap-1.5">
          <p className={cn('min-w-0 text-[13px] font-bold leading-tight sm:text-sm', booked ? 'text-white/45' : 'text-white')}>
            {roomName(r)}{r.room_no ? <span className="font-semibold text-white/60"> · {r.room_no}</span> : null}
          </p>
          {badge ? <span className="shrink-0 rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-200">{badge}</span> : null}
        </div>
        <p className={cn('pointer-events-none relative mt-1 flex flex-wrap gap-x-2.5 text-[11px]', booked ? 'text-white/35' : 'text-white/70')}>
          {r.max_guests ? <span className="inline-flex items-center gap-1"><Users aria-hidden className="size-3" />{t.hbPax.replace('{n}', n(r.max_guests))}</span> : null}
          {bed ? <span className="hidden items-center gap-1 sm:inline-flex"><BedDouble aria-hidden className="size-3" />{bed}</span> : null}
          {r.units > 1 ? <span>× {n(r.units)}</span> : null}
        </p>
        <div className={cn('pointer-events-none relative mt-2 rounded-xl px-2.5 py-1.5', booked ? 'bg-white/[.03]' : 'bg-forest-950/50')}>
          {r.pricing ? (
            <>
              <p className={cn('text-[13px] font-bold sm:text-[15px]', booked ? 'text-white/40' : 'text-amber-200')}>{money(lowestOf(r.pricing))}<span className="text-[10px] font-semibold text-white/60 sm:text-[11px]"> {t.ppPerPerson}</span></p>
              <p className="text-[10px] leading-snug text-white/55">{r.pricing.day ? t.dayTripStay : t.hbSharing.replace('{n}', n(top[0]?.g || 1))}{small ? <span className="hidden sm:inline"> · {t.hbSmallGroup.replace('{n}', n(small.g)).replace('{price}', money(small.p))}</span> : null}</p>
            </>
          ) : <p className={cn('text-[13px] font-bold sm:text-[15px]', booked ? 'text-white/40' : 'text-amber-200')}>{money(r.price)}<span className="text-[10px] font-semibold text-white/60 sm:text-[11px]"> {dayTrip ? t.perDay : t.ppPerNight}</span></p>}
        </div>
        <div className="relative mt-auto flex items-center justify-between gap-1 pt-2">
          <span className={cn('pointer-events-none inline-flex items-center gap-1 text-[11px] font-bold',
            status === 'selected' ? 'text-ember-300' : status === 'booked' ? 'text-white/40' : status === 'free' ? 'text-emerald-300' : 'text-white/55')} data-testid="cabin-status">
            {status === 'selected' ? <><Check aria-hidden className="size-3.5" />{t.hbSelected}{r.units > 1 ? ` × ${n(q)}` : ''}</>
              : status === 'booked' ? <><Lock aria-hidden className="size-3" />{t.hbBooked}</>
                : status === 'free' ? <><i aria-hidden className="size-2 rounded-full bg-emerald-400" />{r.units > 1 ? t.stayLeft.replace('{n}', n(max)) : t.hbFree}</>
                  : <>{t.hbPickDates}</>}
            {r.pricing?.share && shareRoomId !== r.id ? <span className="ml-1 hidden rounded bg-white/10 px-1 py-px text-[10px] font-semibold text-white/70 sm:inline">{t.hbShared}</span> : null}
          </span>
          <button type="button" onClick={() => onView(r.id)} className="relative z-10 inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-semibold text-white/70 underline-offset-2 hover:text-white hover:underline" aria-label={`${t.hbDetails}: ${roomName(r)}`}>
            <Info aria-hidden className="size-3.5" /><span className="hidden sm:inline">{t.hbDetails}</span>
          </button>
        </div>
      </div>
    );
  };

  const end = (label: string, bow?: boolean) => (
    <div className={cn('relative mx-auto flex items-center justify-center gap-2 bg-white/[.07] py-2.5 text-xs font-bold text-white/80 ring-1 ring-white/15', en && 'uppercase tracking-[.2em]',
      bow ? 'w-full rounded-t-[50%_2.5rem] pt-5 sm:rounded-t-[50%_4rem] sm:pt-7' : 'w-full rounded-b-3xl')}>
      {bow ? <Anchor aria-hidden className="size-3.5 text-amber-200" /> : null}{label}
    </div>
  );

  return (
    <section className="relative overflow-hidden rounded-3xl bg-forest-950 p-4 text-white shadow-[0_24px_60px_-28px_rgba(18,21,48,.8)] sm:p-6" data-testid="boat-layout" aria-labelledby="boat-layout-title">
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[.07] [background-image:linear-gradient(rgba(255,255,255,.6)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.6)_1px,transparent_1px)] [background-size:28px_28px]" />
      <div className="relative flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 id="boat-layout-title" className="flex items-center gap-2 text-xl font-bold"><Ship aria-hidden className="size-5 text-amber-200" />{t.hbLayout}</h3>
          <p className="mt-0.5 text-sm text-white/65">{t.hbLayoutHint}</p>
        </div>
        {plan.length > 1 ? (
          <div role="tablist" aria-label={t.hbDeck} className="flex flex-wrap gap-1.5 rounded-full bg-white/[.06] p-1 ring-1 ring-white/10">
            {plan.map((d, i) => (
              <button key={i} type="button" role="tab" aria-selected={i === tab} onClick={() => setTab(i)} data-testid="deck-tab"
                className={cn('rounded-full px-4 py-1.5 text-sm font-bold transition', i === tab ? 'bg-amber-300 text-forest-950' : 'text-white/75 hover:text-white')}>{tx(d.deck, 'name')}</button>
            ))}
          </div>
        ) : null}
      </div>

      <dl className="relative mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { k: t.hbDeck, v: tx(deck.deck, 'name') },
          { k: t.hbCabins, v: n(cabins) },
          { k: t.hbGuests, v: guests ? n(guests) : '—' },
          { k: t.hbHighlight, v: tx(deck.deck, 'note') || '—' },
        ].map((x) => (
          <div key={x.k} className="rounded-xl bg-white/[.06] px-3 py-2 ring-1 ring-white/10">
            <dt className={cn('text-[11px] font-semibold text-white/55', en && 'uppercase tracking-wider')}>{x.k}</dt>
            <dd className="mt-0.5 line-clamp-2 text-sm font-bold leading-snug text-white">{x.v}</dd>
          </div>
        ))}
      </dl>

      <div className="relative mt-5" data-testid="boat-plan">
        {end(tx(deck.deck, 'front') || t.hbFront, true)}
        <div className="border-x border-white/15 bg-white/[.02] px-2 pb-3 pt-2 sm:px-4">
          <div className={cn('grid grid-cols-[1fr_1.4rem_1fr] gap-x-1.5 pb-2 text-[11px] font-semibold text-white/50 sm:grid-cols-[1fr_3rem_1fr] sm:gap-x-3', en && 'uppercase tracking-wider')}>
            <span>{t.hbLeft}</span><span className="hidden text-center leading-tight sm:block">{t.hbWalkway}</span><span className="col-start-3 text-right">{t.hbRight}</span>
          </div>
          <div className="space-y-2 sm:space-y-3">
            {deck.rows.map((row) => (
              row.center.length ? (
                <div key={row.row} className="grid gap-2">{row.center.map(tile)}</div>
              ) : (
                <div key={row.row} className="grid grid-cols-[1fr_1.4rem_1fr] items-stretch gap-x-1.5 sm:grid-cols-[1fr_3rem_1fr] sm:gap-x-3">
                  <div className="grid gap-2">{row.left.length ? row.left.map(tile) : <span className="rounded-2xl border border-dashed border-white/10" />}</div>
                  <div aria-hidden className="relative"><span className="absolute inset-y-0 left-1/2 border-l border-dashed border-white/20" /></div>
                  <div className="grid gap-2">{row.right.length ? row.right.map(tile) : <span className="rounded-2xl border border-dashed border-white/10" />}</div>
                </div>
              )
            ))}
          </div>
        </div>
        {end(tx(deck.deck, 'back') || t.hbBack)}
      </div>

      <p className="relative mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/65">
        <span className="inline-flex items-center gap-1.5"><i className="size-3 rounded bg-white/[.12] ring-1 ring-white/30" />{t.hbFree}</span>
        <span className="inline-flex items-center gap-1.5"><i className="size-3 rounded bg-ember-600/40 ring-2 ring-ember-500" />{t.hbSelected}</span>
        <span className="inline-flex items-center gap-1.5"><i className="size-3 rounded bg-white/[.03] ring-1 ring-white/10 [background-image:repeating-linear-gradient(135deg,transparent_0_3px,rgba(255,255,255,.2)_3px_5px)]" />{t.hbBooked}</span>
        {!hasDates ? <span className="font-semibold text-amber-200">{t.hbDatesFirst}</span> : null}
      </p>
    </section>
  );
}
