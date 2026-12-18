'use client';

import { CImage } from './CImage';
import { useState } from 'react';
import { cn } from '@/lib/cn';
import { LightboxDialog } from './Lightbox';

/** Thumbnail strip/grid that opens the shared lightbox. */
export function Gallery({ images, alt, limit = 9, className, variant = 'grid', moreLabel }: { images: string[]; alt: string; limit?: number; className?: string; variant?: 'grid' | 'strip'; moreLabel?: string }) {
  const [index, setIndex] = useState<number | null>(null);
  if (!images.length) return null;
  const shown = images.slice(0, limit);
  const shots = images.map((src, n) => ({ src, alt: `${alt} ${n + 1}` }));
  const strip = variant === 'strip';
  return (
    <>
      <ul data-images={JSON.stringify(images)} className={cn(strip ? 'grid grid-cols-3 gap-2 sm:grid-cols-6' : 'grid grid-cols-2 gap-2 sm:grid-cols-3', className)}>
        {shown.map((src, n) => (
          <li key={src} className={cn(!strip && n === 0 && 'col-span-2 row-span-2')}>
            <button type="button" onClick={() => setIndex(n)} className={cn('group relative block aspect-square w-full overflow-hidden bg-sand-200', strip ? 'rounded-xl' : 'rounded-md')}>
              <CImage src={src} alt={`${alt} ${n + 1}`} fill sizes={!strip && n === 0 ? '(min-width:1024px) 40vw, 100vw' : '(min-width:1024px) 12vw, 25vw'} className="object-cover transition-transform duration-500 group-hover:scale-105" />
              {n === shown.length - 1 && images.length > shown.length ? (
                <span className="absolute inset-0 grid place-items-center bg-forest-950/60 text-lg font-bold text-white">+{images.length - shown.length}<span className="sr-only">{moreLabel}</span></span>
              ) : null}
            </button>
          </li>
        ))}
      </ul>
      <LightboxDialog shots={shots} index={index} onIndex={setIndex} />
    </>
  );
}

/** A single large image that opens the lightbox, with the rest of the set behind it. */
export function CoverZoom({ images, alt, className, viewAllLabel }: { images: string[]; alt: string; className?: string; viewAllLabel: string }) {
  const [index, setIndex] = useState<number | null>(null);
  const shots = images.map((src, n) => ({ src, alt: `${alt} ${n + 1}` }));
  if (!images.length) return null;
  return (
    <>
      <button type="button" onClick={() => setIndex(0)} className={cn('group relative block w-full overflow-hidden rounded-[1.25rem] bg-sand-200', className)} data-cover-zoom={JSON.stringify(images)}>
        <CImage src={images[0]} alt={alt} fill priority sizes="(min-width:1280px) 72rem, 100vw" className="object-cover transition-transform duration-700 group-hover:scale-[1.02]" />
        <span className="absolute bottom-4 right-4 rounded-full bg-white/90 px-4 py-2 text-sm font-semibold text-forest-950 shadow-sm backdrop-blur">
          {viewAllLabel}{images.length > 1 ? ` (${images.length})` : ''}
        </span>
      </button>
      <LightboxDialog shots={shots} index={index} onIndex={setIndex} />
    </>
  );
}

/** Hotel-style photo grid: one large photo and four smaller ones, "Show all photos" opens the lightbox. */
export function PhotoMosaic({ images, alt, showAllLabel }: { images: string[]; alt: string; showAllLabel: string }) {
  const [index, setIndex] = useState<number | null>(null);
  if (!images.length) return null;
  const shots = images.map((src, n) => ({ src, alt: `${alt} ${n + 1}` }));
  const small = images.slice(1, 5);
  return (
    <div className="relative" data-mosaic>
      <div className={cn('grid gap-2 overflow-hidden rounded-[1.5rem]', small.length ? 'md:h-[26rem] md:grid-cols-4 md:grid-rows-2 lg:h-[30rem]' : '')}>
        <button type="button" onClick={() => setIndex(0)} className={cn('group relative block aspect-[4/3] w-full overflow-hidden bg-sand-200 md:aspect-auto', small.length ? 'md:col-span-2 md:row-span-2' : 'md:aspect-[21/9]')}>
          <CImage src={images[0]} alt={alt} fill priority sizes="(min-width:768px) 50vw, 100vw" className="object-cover transition-transform duration-700 group-hover:scale-[1.03]" />
        </button>
        {small.map((src, n) => (
          <button key={src} type="button" onClick={() => setIndex(n + 1)} className={cn('group relative hidden overflow-hidden bg-sand-200 md:block', small.length < 4 && n === small.length - 1 && 'md:col-span-2', small.length < 3 && 'md:row-span-2')}>
            <CImage src={src} alt={`${alt} ${n + 2}`} fill sizes="25vw" className="object-cover transition-transform duration-700 group-hover:scale-[1.05]" />
          </button>
        ))}
      </div>
      <button type="button" onClick={() => setIndex(0)} className="absolute bottom-4 right-4 inline-flex items-center gap-2 rounded-full bg-white/95 px-4 py-2 text-sm font-semibold text-forest-950 shadow-lg backdrop-blur hover:bg-white" data-cover-zoom={JSON.stringify(images)}>
        <svg aria-hidden viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></svg>
        {showAllLabel} ({images.length})
      </button>
      <LightboxDialog shots={shots} index={index} onIndex={setIndex} />
    </div>
  );
}
