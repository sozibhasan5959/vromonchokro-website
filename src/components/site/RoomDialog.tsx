'use client';

import { useEffect, useRef, useState } from 'react';
import { BedDouble, ChevronLeft, ChevronRight, DoorOpen, Expand, Minus, Play, Plus, Users, X } from 'lucide-react';
import { CImage } from './CImage';
import { VideoPlayer } from './VideoPlayer';
import { LightboxDialog } from './Lightbox';
import { AmenityItem } from './amenity-icon';
import { cn } from '@/lib/cn';
import { digits, type Locale } from '@/lib/i18n';
import { parseVideo } from '@/lib/video';
import type { Dict } from '@/lib/dictionary';
import { PersonRates, lowestOf, type RoomPricingInfo } from './PersonRates';

export type RoomMedia = { type: 'image' | 'video'; url: string };
export type StayRoom = {
  id: number; name_bn: string; name_en: string; note_bn: string | null; note_en: string | null; units: number; max_guests: number | null; price: number; free: number[];
  /** Price for a same-day trip (per room, or per person with `pricing`); null = one night's price. */
  day_price?: number | null;
  bed_bn?: string | null; bed_en?: string | null; description_bn?: string | null; description_en?: string | null;
  amenities_bn?: string[]; amenities_en?: string[]; media?: RoomMedia[];
  /** Place on the boat layout (houseboats). */
  deck?: string | null; side?: string | null; row_no?: number | null; room_no?: string | null; badge_bn?: string | null; badge_en?: string | null;
  /** Set when the room is priced per person by group size (houseboats). */
  pricing?: RoomPricingInfo | null;
};

type Props = {
  room: StayRoom | null; onClose: () => void; locale: Locale; t: Dict;
  nights: number; dayTrip?: boolean; free: number; qty: number; onQty: (n: number) => void; money: (n: number) => string;
};

/**
 * One room, the way resort websites show it: big photo / video viewer with thumbnails, then the bed, guests,
 * description and every facility with an icon, and the add-to-booking control. Opens from the room's photo or name.
 */
export function RoomDialog({ room, onClose, locale, t, nights, dayTrip, free, qty, onQty, money }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [i, setI] = useState(0);
  const [zoom, setZoom] = useState<number | null>(null);
  const en = locale === 'en';
  const n = (x: number) => digits(x, locale);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (room && !el.open) { setI(0); el.showModal(); document.documentElement.style.overflow = 'hidden'; }
    if (!room && el.open) el.close();
    if (!room) document.documentElement.style.overflow = '';
  }, [room]);
  useEffect(() => () => { document.documentElement.style.overflow = ''; }, []);

  const media = (room?.media || []).filter((m) => m.type === 'image' || parseVideo(m.url));
  const count = media.length;
  const step = (d: number) => count && setI((x) => (x + d + count) % count);
  useEffect(() => {
    if (!room || zoom !== null) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.('input,select,textarea')) return;
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room, zoom, count]);

  const name = room ? (en ? room.name_en : room.name_bn) || room.name_bn : '';
  const bed = room ? (en ? room.bed_en : room.bed_bn) : null;
  const desc = room ? (en ? room.description_en : room.description_bn) : null;
  const note = room ? (en ? room.note_en : room.note_bn) : null;
  const ams = room ? (en ? room.amenities_en : room.amenities_bn) || [] : [];
  const cur = media[i];
  const video = cur?.type === 'video' ? parseVideo(cur.url) : null;
  const images = media.filter((m) => m.type === 'image');
  const shots = images.map((m, k) => ({ src: m.url, alt: `${name} ${k + 1}` }));
  const soldOut = nights > 0 && free === 0;

  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} aria-label={name} data-testid="room-dialog"
      className="m-auto max-h-[calc(100dvh-1rem)] w-[min(68rem,calc(100vw-1rem))] overflow-hidden rounded-3xl bg-white p-0 text-ink-900 shadow-2xl backdrop:bg-forest-950/75 backdrop:backdrop-blur-sm sm:max-h-[calc(100dvh-3rem)]">
      {room ? (
        <div className="grid max-h-[inherit] grid-cols-1 overflow-y-auto md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] md:overflow-hidden">
          {/* Media */}
          <div className="min-w-0 bg-forest-950 md:flex md:max-h-[calc(100dvh-3rem)] md:flex-col">
            <div className="relative aspect-[4/3] md:aspect-auto md:min-h-[24rem] md:flex-1">
              {video ? (
                <VideoPlayer key={cur!.url} video={video} poster={images[0]?.url} title={name} playLabel={t.stayVideo} className="absolute inset-0" />
              ) : cur ? (
                <button type="button" className="group absolute inset-0" onClick={() => setZoom(images.indexOf(cur))} aria-label={t.stayShowAll}>
                  <CImage key={cur.url} src={cur.url} alt={`${name} ${i + 1}`} fill sizes="(min-width:768px) 640px, 100vw" className="object-cover" priority />
                  <span className="absolute right-3 top-3 grid size-9 place-items-center rounded-full bg-black/45 text-white opacity-0 transition group-hover:opacity-100"><Expand className="size-4" /></span>
                </button>
              ) : (
                <span className="absolute inset-0 grid place-items-center text-forest-300"><BedDouble className="size-16" /></span>
              )}
              {count > 1 ? (
                <>
                  <button type="button" onClick={() => step(-1)} className="absolute left-3 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-forest-950 shadow-lg hover:bg-white" aria-label={t.stayPrevPhoto}><ChevronLeft className="size-5" /></button>
                  <button type="button" onClick={() => step(1)} className="absolute right-3 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-forest-950 shadow-lg hover:bg-white" aria-label={t.stayNextPhoto}><ChevronRight className="size-5" /></button>
                  <span className="absolute bottom-3 left-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold text-white">{n(i + 1)} / {n(count)}</span>
                </>
              ) : null}
            </div>
            {count > 1 ? (
              <div className="flex gap-2 overflow-x-auto p-3" data-testid="room-thumbs">
                {media.map((m, k) => {
                  const v = m.type === 'video' ? parseVideo(m.url) : null;
                  const thumb = m.type === 'image' ? m.url : v?.thumb || images[0]?.url;
                  return (
                    <button key={m.url + k} type="button" onClick={() => setI(k)} aria-label={`${name} ${k + 1}`} aria-current={k === i}
                      className={cn('relative h-14 w-20 shrink-0 overflow-hidden rounded-lg ring-2 transition', k === i ? 'ring-white' : 'opacity-60 ring-transparent hover:opacity-100')}>
                      {thumb ? <CImage src={thumb} alt="" fill sizes="80px" className="object-cover" /> : <span className="absolute inset-0 bg-forest-800" />}
                      {m.type === 'video' ? <span className="absolute inset-0 grid place-items-center bg-black/35 text-white"><Play className="size-4 fill-current" /></span> : null}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>

          {/* Details */}
          <div className="flex min-h-0 min-w-0 flex-col md:max-h-[calc(100dvh-3rem)]">
            <div className="flex-1 space-y-5 p-5 sm:p-7 md:overflow-y-auto">
              <div className="pr-10">
                <h2 className="text-2xl font-bold leading-tight text-forest-950">{name}</h2>
                {note ? <p className="mt-1 text-sm text-ink-600">{note}</p> : null}
              </div>
              <ul className="flex flex-wrap gap-2 text-sm">
                {bed ? <li className="inline-flex items-center gap-1.5 rounded-full bg-sand-100 px-3 py-1 text-ink-800"><BedDouble className="size-4 text-forest-700" />{bed}</li> : null}
                {room.max_guests ? <li className="inline-flex items-center gap-1.5 rounded-full bg-sand-100 px-3 py-1 text-ink-800"><Users className="size-4 text-forest-700" />{t.stayMaxGuests.replace('{n}', n(room.max_guests))}</li> : null}
                {room.units > 1 ? <li className="inline-flex items-center gap-1.5 rounded-full bg-sand-100 px-3 py-1 text-ink-800"><DoorOpen className="size-4 text-forest-700" />{t.stayUnits.replace('{n}', n(room.units))}</li> : null}
              </ul>
              {room.pricing ? <PersonRates p={room.pricing} t={t} locale={locale} money={money} maxGuests={room.max_guests} /> : null}
              {desc ? (
                <section>
                  <h3 className="mb-1.5 text-sm font-bold uppercase tracking-wide text-ink-500">{t.stayAbout}</h3>
                  <p className="whitespace-pre-line text-[15px] leading-relaxed text-ink-800">{desc}</p>
                </section>
              ) : null}
              {ams.length ? (
                <section>
                  <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-ink-500">{t.stayFacilities}</h3>
                  <ul className="grid gap-x-4 gap-y-2.5 sm:grid-cols-2" data-testid="room-amenities">{ams.map((a) => <AmenityItem key={a} text={a} />)}</ul>
                </section>
              ) : null}
            </div>
            {/* Price + add */}
            <div className="sticky bottom-0 border-t border-sand-200 bg-sand-50 p-4 sm:px-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  {room.pricing ? <p><b className="text-2xl text-ember-700">{money(lowestOf(room.pricing))}</b> <span className="text-sm text-ink-500">{t.ppPerPerson} · {dayTrip ? t.perDay : t.ppPerNight}</span></p>
                    : <p><b className="text-2xl text-ember-700">{money(room.price)}</b> <span className="text-sm text-ink-500">{dayTrip ? t.perDay : t.perNight}</span></p>}
                  {!dayTrip && room.day_price ? <p className="text-xs font-semibold text-ink-700">{(room.pricing ? t.dayRateEach : t.dayRateLine).replace('{price}', money(room.day_price))}</p> : null}
                  <p className={cn('text-xs font-semibold', soldOut ? 'text-ember-700' : 'text-forest-700')}>
                    {nights ? (soldOut ? t.stayNotFree : `${room.units > 1 ? t.stayLeft.replace('{n}', n(free)) : t.stayFree} · ${dayTrip ? t.dayTripStay : t.stayNights.replace('{n}', n(nights))}${room.pricing ? '' : `: ${money(room.price * Math.max(1, qty) * nights)}`}`) : t.stayDatesFirst}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {qty ? (
                    <div className="inline-flex items-center rounded-full bg-forest-800 text-white">
                      <button type="button" onClick={() => onQty(qty - 1)} className="grid size-10 place-items-center rounded-full hover:bg-forest-700" aria-label={`− ${name}`}><Minus className="size-4" /></button>
                      <span className="min-w-8 text-center font-bold">{n(qty)}</span>
                      <button type="button" onClick={() => onQty(qty + 1)} disabled={qty >= free} className="grid size-10 place-items-center rounded-full hover:bg-forest-700 disabled:opacity-40" aria-label={`+ ${name}`}><Plus className="size-4" /></button>
                    </div>
                  ) : (
                    <button type="button" onClick={() => onQty(1)} disabled={soldOut} className="inline-flex items-center gap-1.5 rounded-full bg-forest-800 px-5 py-2.5 text-sm font-bold text-white hover:bg-forest-700 disabled:opacity-40">
                      <Plus className="size-4" />{t.staySelectThis}
                    </button>
                  )}
                  {qty ? <button type="button" onClick={onClose} className="rounded-full bg-ember-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-ember-700">{t.stayDone}</button> : null}
                </div>
              </div>
            </div>
          </div>
          <button type="button" onClick={onClose} className="absolute right-3 top-3 z-10 grid size-10 place-items-center rounded-full bg-white text-forest-950 shadow-lg ring-1 ring-black/5 hover:bg-sand-100" aria-label={t.close}><X className="size-5" /></button>
        </div>
      ) : null}
      <LightboxDialog shots={shots} index={zoom} onIndex={setZoom} />
    </dialog>
  );
}
