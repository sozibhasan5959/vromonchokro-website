'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';

type Slide = { id: number; title: string; image: string };

/**
 * Cinematic hero: crossfading photography with the place name set very large.
 * Autoplay pauses on hover/focus and is off entirely for reduced-motion users.
 */
export function HeroSlider({ slides, heading, sub, badge, children }: { slides: Slide[]; heading: string; sub?: string | null; badge?: string; children?: React.ReactNode }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
  }, []);

  useEffect(() => {
    if (paused || reduced || slides.length < 2) return;
    const id = setTimeout(() => setI((n) => (n + 1) % slides.length), 6500);
    return () => clearTimeout(id);
  }, [i, paused, reduced, slides.length]);

  return (
    <section
      aria-roledescription="carousel"
      aria-label={heading}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      className="relative isolate bg-forest-950 pb-16 pt-16 text-center text-white md:pb-24 md:pt-24"
    >
      <div className="absolute inset-0 -z-20 overflow-hidden">
        {slides.map((s, n) => (
          <div key={s.id} aria-hidden={n !== i} className={cn('absolute inset-0 transition-opacity duration-[1400ms] ease-out', n === i ? 'opacity-100' : 'opacity-0')}>
            <Image
              src={s.image}
              alt={n === i ? s.title : ''}
              fill
              priority={n === 0}
              sizes="100vw"
              className={cn('object-cover transition-transform duration-[8000ms] ease-out', n === i && !reduced ? 'scale-[1.05]' : 'scale-100')}
            />
          </div>
        ))}
      </div>
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-forest-950/60 via-forest-950/45 to-forest-950/70" />
      <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-24 bg-gradient-to-t from-paper to-transparent" />

      <div className="container-x">
        <p className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/15 px-4 py-1.5 text-sm font-medium text-white backdrop-blur">
          <span aria-hidden className="size-1.5 rounded-full bg-forest-200" />
          {badge}
        </p>
        <h1 className="mx-auto mt-6 max-w-4xl text-[2.4rem] font-extrabold leading-[1.08] text-white drop-shadow-[0_2px_18px_rgb(0_0_0/0.35)] md:text-[4.25rem]">{heading}</h1>
        {sub ? <p className="mx-auto mt-5 max-w-2xl text-base text-white/90 md:text-lg">{sub}</p> : null}
      </div>
      <div className="mt-10 md:mt-12">{children}</div>
      {slides.length > 1 ? (
        <div className="mt-8 flex justify-center gap-2" aria-label="Slides">
          {slides.map((s, n) => (
            <button key={s.id} type="button" onClick={() => setI(n)} aria-current={n === i} aria-label={s.title}
              className={cn('h-1.5 rounded-full transition-all', n === i ? 'w-8 bg-forest-700' : 'w-1.5 bg-ink-300 hover:bg-ink-500')} />
          ))}
        </div>
      ) : null}
    </section>
  );
}
