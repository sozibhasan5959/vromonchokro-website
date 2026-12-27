'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Hotel, Images, MapPin, Mountain, Plane, Share2, Ship } from 'lucide-react';
import { CImage } from './CImage';
import { LightboxDialog } from './Lightbox';
import { cn } from '@/lib/cn';

type Labels = { back: string; share: string; copied: string; photos: string; badge: string; from: string; perPerson?: string; cta: string; all: string; boat: string; cabins: string };

const ICON = { boat: Ship, resort: Hotel, tour: Mountain, abroad: Plane };

/** Hero of a houseboat, resort or tour: a full-width photo slider with the name over it, back link, share and "all photos". */
export function HouseboatHero({ images, name, summary, location, backHref, labels, price, priceNote, icon = 'boat' }: {
  images: string[]; name: string; summary: string; location: string; backHref: string; labels: Labels; price: string | null; priceNote: string | null; icon?: keyof typeof ICON;
}) {
  const Icon = ICON[icon];
  const [i, setI] = useState(0);
  const [box, setBox] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [paused, setPaused] = useState(false);
  const count = images.length;
  const go = useCallback((d: number) => count && setI((x) => (x + d + count) % count), [count]);
  useEffect(() => {
    if (count < 2 || paused || box !== null) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => go(1), 6000);
    return () => window.clearInterval(id);
  }, [count, paused, box, go]);

  async function share() {
    const url = window.location.href;
    if (typeof navigator.share === 'function') { navigator.share({ title: name, url }).catch(() => {}); return; }
    try { await navigator.clipboard.writeText(url); setCopied(true); window.setTimeout(() => setCopied(false), 2000); } catch { /* ignore */ }
  }

  return (
    <div className="relative" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} data-testid="hb-hero">
      <div className="mb-3 flex items-center justify-between gap-3">
        <Link href={backHref} className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-forest-900"><ArrowLeft aria-hidden className="size-4" />{labels.back}</Link>
        <button type="button" onClick={share} className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-sm font-semibold text-forest-900 ring-1 ring-sand-300 hover:bg-sand-50" aria-live="polite">
          {copied ? <Check aria-hidden className="size-4 text-forest-700" /> : <Share2 aria-hidden className="size-4" />}{copied ? labels.copied : labels.share}
        </button>
      </div>
      <div className="relative isolate h-[26rem] overflow-hidden rounded-[1.75rem] bg-forest-950 sm:h-[30rem] lg:h-[34rem]">
        {images.map((src, n) => (
          <div key={src} aria-hidden={n !== i} className={cn('absolute inset-0 transition-opacity duration-1000', n === i ? 'opacity-100' : 'opacity-0')}>
            {n === i || n === (i + 1) % count || n === (i - 1 + count) % count ? (
              <CImage src={src} alt={n === 0 ? name : `${name} ${n + 1}`} fill priority={n === 0} sizes="100vw" className={cn('object-cover', n === i && 'animate-[hbzoom_9s_ease-out_both]')} />
            ) : null}
          </div>
        ))}
        {!count ? <span className="absolute inset-0 grid place-items-center text-forest-700"><Icon className="size-16" /></span> : null}
        <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-forest-950 via-forest-950/45 to-forest-950/10" />
        <div className="absolute inset-x-0 bottom-0 flex flex-col gap-5 p-5 sm:p-8 lg:flex-row lg:items-end lg:justify-between lg:p-10">
          <div className="max-w-3xl text-white">
            <p className="flex flex-wrap items-center gap-2 text-xs font-bold">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-300 px-3 py-1 text-forest-950"><Icon aria-hidden className="size-3.5" />{labels.badge}</span>
              {location ? <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 font-semibold normal-case tracking-normal backdrop-blur"><MapPin aria-hidden className="size-3.5" />{location}</span> : null}
            </p>
            <h1 className="mt-3 text-[2.1rem] font-bold leading-[1.1] drop-shadow-sm sm:text-5xl lg:text-[3.4rem]">{name}</h1>
            {summary ? <p className="mt-3 line-clamp-3 max-w-2xl text-base leading-relaxed text-white/85 sm:text-lg">{summary}</p> : null}
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-3">
            {price ? (
              <p className="rounded-2xl bg-white/10 px-4 py-2.5 leading-tight text-white ring-1 ring-white/20 backdrop-blur">
                <span className="block text-[11px] uppercase tracking-wide text-white/70">{labels.from}</span>
                <b className="font-display text-2xl text-amber-200">{price}</b>{priceNote ? <span className="block text-[11px] text-white/70">{priceNote}</span> : null}
              </p>
            ) : null}
            <a href="#availability" className="rounded-full bg-ember-600 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-ember-600/30 transition hover:bg-ember-700">{labels.cta}</a>
          </div>
        </div>
        {count > 1 ? (
          <>
            <button type="button" onClick={() => go(-1)} aria-label="‹" className="absolute left-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-white ring-1 ring-white/25 backdrop-blur transition hover:bg-white/30"><ChevronLeft className="size-5" /></button>
            <button type="button" onClick={() => go(1)} aria-label="›" className="absolute right-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-white ring-1 ring-white/25 backdrop-blur transition hover:bg-white/30"><ChevronRight className="size-5" /></button>
            <div className="absolute right-4 top-4 flex items-center gap-2">
              <button type="button" onClick={() => setBox(i)} className="inline-flex items-center gap-1.5 rounded-full bg-forest-950/60 px-3.5 py-1.5 text-xs font-bold text-white ring-1 ring-white/20 backdrop-blur hover:bg-forest-950/80" data-testid="hb-all-photos">
                <Images aria-hidden className="size-4" />{labels.photos.replace('{n}', String(count))}
              </button>
            </div>
            <div className="absolute left-1/2 top-4 hidden -translate-x-1/2 gap-1.5 sm:flex" role="tablist">
              {images.slice(0, 14).map((_, n) => (
                <button key={n} type="button" role="tab" aria-selected={n === i} aria-label={`${n + 1}`} onClick={() => setI(n)}
                  className={cn('h-1.5 rounded-full transition-all', n === i ? 'w-7 bg-amber-300' : 'w-1.5 bg-white/50 hover:bg-white')} />
              ))}
            </div>
          </>
        ) : null}
      </div>
      <LightboxDialog shots={images.map((src, n) => ({ src, alt: `${name} ${n + 1}` }))} index={box} onIndex={setBox} />
    </div>
  );
}

/** Photo wall with filter chips: every photo, the boat's own, or the cabins' (with the cabin name). */
export function BoatGallery({ boat, cabins, name, labels }: { boat: string[]; cabins: { src: string; label: string }[]; name: string; labels: Pick<Labels, 'all' | 'boat' | 'cabins'> }) {
  const all = [...boat.map((src) => ({ src, label: '', kind: 'boat' as const })), ...cabins.map((c) => ({ ...c, kind: 'cabin' as const }))];
  const [f, setF] = useState<'all' | 'boat' | 'cabin'>('all');
  const [box, setBox] = useState<number | null>(null);
  const shown = all.filter((x) => f === 'all' || x.kind === f);
  if (!all.length) return null;
  const chips = [{ k: 'all' as const, l: labels.all, n: all.length }, { k: 'boat' as const, l: labels.boat, n: boat.length }, { k: 'cabin' as const, l: labels.cabins, n: cabins.length }].filter((c) => c.n);
  return (
    <div data-testid="hb-gallery">
      {chips.length > 2 ? (
        <div className="mb-4 flex flex-wrap gap-2">
          {chips.map((c) => (
            <button key={c.k} type="button" onClick={() => setF(c.k)} aria-pressed={f === c.k}
              className={cn('rounded-full px-4 py-1.5 text-sm font-semibold ring-1 transition', f === c.k ? 'bg-forest-900 text-white ring-forest-900' : 'bg-white text-forest-900 ring-sand-300 hover:ring-forest-500')}>
              {c.l} <span className="opacity-60">{c.n}</span>
            </button>
          ))}
        </div>
      ) : null}
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {shown.map((x, n) => (
          <li key={`${x.kind}${x.src}`} className={cn(n % 7 === 0 && 'sm:col-span-2 sm:row-span-2')}>
            <button type="button" onClick={() => setBox(n)} className="group relative block aspect-[4/3] size-full min-h-full overflow-hidden rounded-xl bg-sand-200">
              <CImage src={x.src} alt={x.label || name} fill sizes="(min-width:1024px) 25vw, 50vw" className="object-cover transition duration-500 group-hover:scale-105" />
              {x.label ? <span className="absolute bottom-2 left-2 rounded-full bg-forest-950/70 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur">{x.label}</span> : null}
            </button>
          </li>
        ))}
      </ul>
      <LightboxDialog shots={shown.map((x, n) => ({ src: x.src, alt: x.label || `${name} ${n + 1}` }))} index={box} onIndex={setBox} />
    </div>
  );
}
