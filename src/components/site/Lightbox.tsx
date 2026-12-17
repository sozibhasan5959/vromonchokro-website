'use client';

import { CImage } from './CImage';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

type Shot = { src: string; alt: string };

/** Full-screen image viewer on a native <dialog>: arrows, Esc and swipe-free buttons. */
export function LightboxDialog({ shots, index, onIndex }: { shots: Shot[]; index: number | null; onIndex: (i: number | null) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const count = shots.length;
  const step = useCallback((d: number) => { if (index !== null && count) onIndex((index + d + count) % count); }, [index, count, onIndex]);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (index !== null && !el.open) el.showModal();
    if (index === null && el.open) el.close();
  }, [index]);

  useEffect(() => {
    if (index === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, step]);

  const shot = index !== null ? shots[index] : null;
  return (
    <dialog
      ref={dialog}
      onClose={() => onIndex(null)}
      onClick={(e) => { if (e.target === e.currentTarget) onIndex(null); }}
      className="m-0 h-full max-h-none w-full max-w-none bg-forest-950/95 p-0 backdrop:bg-black/70"
      aria-label={shot?.alt || 'Photo'}
      data-lightbox
    >
      {shot ? (
        <div className={`relative flex h-full items-center justify-center p-4 md:p-12 ${count > 1 ? 'pb-28 md:pb-32' : ''}`} onClick={(e) => { if (e.target === e.currentTarget) onIndex(null); }}>
          <div className="relative h-full w-full">
            <CImage src={shot.src} alt={shot.alt} fill sizes="100vw" className="object-contain" />
          </div>
          <button type="button" onClick={() => onIndex(null)} className="absolute right-4 top-4 grid size-11 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"><X aria-hidden /><span className="sr-only">Close</span></button>
          {count > 1 ? (
            <>
              <button type="button" onClick={() => step(-1)} className="absolute left-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"><ChevronLeft aria-hidden /><span className="sr-only">Previous</span></button>
              <button type="button" onClick={() => step(1)} className="absolute right-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"><ChevronRight aria-hidden /><span className="sr-only">Next</span></button>
              <div className="absolute inset-x-0 bottom-3 flex flex-col items-center gap-2 px-4">
                <p className="text-sm text-white/70">{(index ?? 0) + 1} / {count}</p>
                <div className="flex max-w-full gap-2 overflow-x-auto pb-1" data-lightbox-thumbs>
                  {shots.map((s, i) => (
                    <button key={s.src + i} type="button" onClick={() => onIndex(i)} aria-label={`${i + 1}`} aria-current={i === index}
                      className={`relative h-12 w-16 shrink-0 overflow-hidden rounded-md ring-2 transition md:h-14 md:w-20 ${i === index ? 'opacity-100 ring-white' : 'opacity-50 ring-transparent hover:opacity-90'}`}>
                      <CImage src={s.src} alt="" fill sizes="80px" className="object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : null}
        </div>
      ) : null}
    </dialog>
  );
}

/**
 * Wraps server-rendered markup. Any descendant with `data-zoom="<src>"` (and optional `data-zoom-alt`)
 * opens the viewer, and every such element inside the scope becomes part of the same set.
 */
export function LightboxScope({ children, className }: { children: ReactNode; className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const [shots, setShots] = useState<Shot[]>([]);
  const [index, setIndex] = useState<number | null>(null);

  const onClick = (e: React.MouseEvent) => {
    const hit = (e.target as HTMLElement).closest<HTMLElement>('[data-zoom]');
    if (!hit || !root.current?.contains(hit)) return;
    e.preventDefault();
    const all = Array.from(root.current.querySelectorAll<HTMLElement>('[data-zoom]'));
    const seen = new Map<string, number>();
    const list: Shot[] = [];
    for (const el of all) {
      const src = el.dataset.zoom!;
      if (!seen.has(src)) { seen.set(src, list.length); list.push({ src, alt: el.dataset.zoomAlt || '' }); }
    }
    setShots(list);
    setIndex(seen.get(hit.dataset.zoom!) ?? 0);
  };

  return (
    <div ref={root} onClick={onClick} className={className}>
      {children}
      <LightboxDialog shots={shots} index={index} onIndex={setIndex} />
    </div>
  );
}
