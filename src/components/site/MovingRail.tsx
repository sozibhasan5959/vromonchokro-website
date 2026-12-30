'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { cn } from '@/lib/cn';

const SPEED = 42; // px per second
type Labels = { prev: string; next: string; pause: string; play: string };

/**
 * A row of cards that keeps moving from right to left, without an end. It can be dragged with the mouse, swiped,
 * scrolled, or stepped with the arrows. It rests while a photo is open, while someone tabs through it, when it is
 * off screen, and for visitors who asked for less motion.
 */
export function MovingRail({ items, itemClass, gapClass = 'gap-4 pr-4', className, labels, tone = 'light', label }: {
  items: ReactNode[]; itemClass: string; gapClass?: string; className?: string; labels: Labels; tone?: 'light' | 'dark'; label?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLUListElement>(null);
  const copy = useRef<HTMLUListElement>(null);
  const pos = useRef(0);
  const nudge = useRef(0);
  const drag = useRef<{ x: number; from: number; moved: boolean; last: number; at: number; v: number } | null>(null);
  const dropClick = useRef(false);
  const holdUntil = useRef(0);
  const [loop, setLoop] = useState(false);
  const [paused, setPaused] = useState(false);
  const [still, setStill] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setStill(mq.matches);
    on(); mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  // Long enough to run round? Checked again when the window or a hidden tab changes size.
  useEffect(() => {
    const check = () => { const b = box.current, f = first.current; if (b && f && b.clientWidth) setLoop(f.scrollWidth > b.clientWidth + 8); };
    check();
    const ro = new ResizeObserver(check);
    if (box.current) ro.observe(box.current);
    if (first.current) ro.observe(first.current);
    return () => ro.disconnect();
  }, []);

  // The second set is only there to make the row endless: not a second stop for keyboards.
  useEffect(() => { copy.current?.querySelectorAll<HTMLElement>('a,button').forEach((e) => { e.tabIndex = -1; }); }, [loop]);

  useEffect(() => {
    const b = box.current;
    if (!b || !loop) return;
    let raf = 0, before = 0, shown = false, set = b.scrollLeft;
    pos.current = b.scrollLeft;
    const io = new IntersectionObserver(([e]) => { shown = e.isIntersecting; }, { rootMargin: '80px' });
    io.observe(b);
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - before) / 1000); before = now;
      const w = first.current?.scrollWidth || 0;
      if (!shown || !w) return;
      if (Math.abs(b.scrollLeft - set) > 2) pos.current = b.scrollLeft; // scrolled or swiped by hand
      const d = drag.current;
      if (d) pos.current = d.from - (d.last - d.x);
      else {
        if (nudge.current) { const step = nudge.current * Math.min(1, dt * 9); pos.current += step; nudge.current = Math.abs(nudge.current) < 0.5 ? 0 : nudge.current - step; }
        const rest = paused || still || now < holdUntil.current || document.querySelector('dialog[open]') || b.querySelector(':focus-visible');
        if (!rest) pos.current += SPEED * dt;
      }
      let p = pos.current;
      while (p >= w) p -= w;
      while (p < 0) p += w;
      if (p !== pos.current && d) d.from += p - pos.current;
      pos.current = p;
      b.scrollLeft = p; set = b.scrollLeft;
    };
    raf = requestAnimationFrame((n) => { before = n; tick(n); });
    return () => { cancelAnimationFrame(raf); io.disconnect(); };
  }, [loop, paused, still]);

  const step = useCallback((dir: number) => {
    const card = first.current?.querySelector('li');
    const by = dir * (card ? card.getBoundingClientRect().width * 2 : 400);
    if (loop) nudge.current += by; else box.current?.scrollBy({ left: by, behavior: 'smooth' });
  }, [loop]);

  const round = cn('absolute top-1/2 z-10 grid size-11 -translate-y-1/2 place-items-center rounded-full shadow-lg ring-1 transition-colors', tone === 'dark' ? 'bg-forest-950/80 text-white ring-white/25 hover:bg-forest-950' : 'bg-white text-forest-900 ring-sand-200 hover:bg-forest-800 hover:text-white');
  const row = cn('flex w-max shrink-0', gapClass);

  return (
    <div className={cn('relative', className)} data-testid="moving-rail" data-moving={loop && !paused && !still ? 'on' : 'off'}>
      <div ref={box} role="group" aria-label={label}
        className={cn('no-scrollbar flex overflow-x-auto overscroll-x-contain', loop ? 'cursor-grab select-none active:cursor-grabbing' : 'justify-center')}
        onDragStart={(e) => e.preventDefault()}
        onTouchStart={() => { holdUntil.current = Infinity; nudge.current = 0; }}
        onTouchEnd={() => { holdUntil.current = performance.now() + 1800; }}
        onTouchCancel={() => { holdUntil.current = performance.now() + 1800; }}
        onPointerDown={(e) => { dropClick.current = false; if (!loop || e.pointerType !== 'mouse' || e.button !== 0) return; nudge.current = 0; drag.current = { x: e.clientX, from: pos.current, moved: false, last: e.clientX, at: e.timeStamp, v: 0 }; }}
        onPointerMove={(e) => {
          const d = drag.current; if (!d) return;
          if (!d.moved && Math.abs(e.clientX - d.x) > 6) { d.moved = true; e.currentTarget.setPointerCapture(e.pointerId); }
          const dt = e.timeStamp - d.at;
          if (dt > 0) d.v = (e.clientX - d.last) / dt;
          d.last = e.clientX; d.at = e.timeStamp;
        }}
        onPointerUp={(e) => { const d = drag.current; drag.current = null; if (!d) return; dropClick.current = d.moved; if (d.moved && e.timeStamp - d.at < 80) nudge.current = -d.v * 220; }}
        onPointerCancel={() => { drag.current = null; }}
        onPointerLeave={() => { if (drag.current && !drag.current.moved) drag.current = null; }}
        onClickCapture={(e) => { if (dropClick.current) { e.preventDefault(); e.stopPropagation(); dropClick.current = false; } }}>
        <ul ref={first} className={row}>{items.map((x, i) => <li key={i} className={itemClass}>{x}</li>)}</ul>
        {loop ? <ul ref={copy} aria-hidden className={row}>{items.map((x, i) => <li key={i} className={itemClass}>{x}</li>)}</ul> : null}
      </div>
      {loop ? (
        <>
          <button type="button" aria-label={labels.prev} onClick={() => step(-1)} className={cn(round, 'left-2 md:left-4')}><ChevronLeft aria-hidden className="size-6" /></button>
          <button type="button" aria-label={labels.next} onClick={() => step(1)} className={cn(round, 'right-2 md:right-4')}><ChevronRight aria-hidden className="size-6" /></button>
          {still ? null : (
            <button type="button" aria-label={paused ? labels.play : labels.pause} title={paused ? labels.play : labels.pause} onClick={() => setPaused(!paused)}
              className={cn('mx-auto mt-5 grid size-9 place-items-center rounded-full transition-colors', tone === 'dark' ? 'text-white/70 hover:bg-white/10 hover:text-white' : 'text-ink-500 hover:bg-forest-50 hover:text-forest-900')}>
              {paused ? <Play aria-hidden className="size-4" /> : <Pause aria-hidden className="size-4" />}
            </button>
          )}
        </>
      ) : null}
    </div>
  );
}
