'use client';

import Image from 'next/image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { cn } from '@/lib/cn';

/** Image grid with an accessible lightbox (native <dialog>, keyboard arrows, Esc to close). */
export function Gallery({ images, alt, limit = 9, className }: { images: string[]; alt: string; limit?: number; className?: string }) {
  const [index, setIndex] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const shown = images.slice(0, limit);
  const open = (n: number) => { setIndex(n); dialog.current?.showModal(); };
  const close = () => { dialog.current?.close(); setIndex(null); };
  const step = useCallback((d: number) => setIndex((i) => (i === null ? i : (i + d + images.length) % images.length)), [images.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (index === null) return;
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, step]);

  if (!images.length) return null;
  return (
    <>
      <ul className={cn('grid grid-cols-2 gap-2 sm:grid-cols-3', className)}>
        {shown.map((src, n) => (
          <li key={src} className={cn(n === 0 && 'col-span-2 row-span-2')}>
            <button type="button" onClick={() => open(n)} className="group relative block aspect-square w-full overflow-hidden rounded-md bg-sand-200">
              <Image src={src} alt={`${alt} ${n + 1}`} fill sizes={n === 0 ? '(min-width:1024px) 40vw, 100vw' : '(min-width:1024px) 20vw, 50vw'} className="object-cover transition-transform duration-500 group-hover:scale-105" />
              {n === shown.length - 1 && images.length > shown.length ? (
                <span className="absolute inset-0 grid place-items-center bg-forest-950/60 text-xl font-bold text-white">+{images.length - shown.length}</span>
              ) : null}
            </button>
          </li>
        ))}
      </ul>
      <dialog ref={dialog} onClose={() => setIndex(null)} className="m-0 h-full max-h-none w-full max-w-none bg-forest-950/95 p-0 backdrop:bg-black/70" aria-label={alt}>
        {index !== null ? (
          <div className="relative flex h-full items-center justify-center p-4 md:p-12">
            <div className="relative h-full w-full">
              <Image src={images[index]} alt={`${alt} ${index + 1}`} fill sizes="100vw" className="object-contain" />
            </div>
            <button type="button" onClick={close} className="absolute right-4 top-4 grid size-11 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"><X aria-hidden /><span className="sr-only">Close</span></button>
            <button type="button" onClick={() => step(-1)} className="absolute left-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"><ChevronLeft aria-hidden /><span className="sr-only">Previous</span></button>
            <button type="button" onClick={() => step(1)} className="absolute right-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"><ChevronRight aria-hidden /><span className="sr-only">Next</span></button>
            <p className="absolute bottom-4 left-1/2 -translate-x-1/2 text-sm text-white/70">{index + 1} / {images.length}</p>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
