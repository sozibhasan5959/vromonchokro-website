'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';

type Slide = { id: number; title: string; image: string };

/**
 * Cinematic hero: crossfading photography with the place name set very large.
 * Autoplay pauses on hover/focus and is off entirely for reduced-motion users.
 */
export function HeroSlider({ slides, heading, sub, children }: { slides: Slide[]; heading: string; sub?: string | null; children?: React.ReactNode }) {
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

  const current = slides[i];

  return (
    <section
      aria-roledescription="carousel"
      aria-label={heading}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      className="relative isolate flex min-h-[40rem] flex-col justify-end bg-forest-950 text-white md:min-h-[min(92svh,54rem)]"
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
            className={cn('object-cover transition-transform duration-[8000ms] ease-out', n === i && !reduced ? 'scale-[1.06]' : 'scale-100')}
          />
        </div>
      ))}
      </div>
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-forest-950 via-forest-950/45 to-forest-950/20" />
      <div className="absolute inset-x-0 top-0 -z-10 h-40 bg-gradient-to-b from-forest-950/70 to-transparent" />

      <div className="container-x pb-8 pt-32 md:pb-40 md:pt-36">
        <div className="grid items-end gap-10 lg:grid-cols-[1fr_auto]">
          <div>
            <p
              key={current?.id}
              className="font-display text-[clamp(3.2rem,11vw,8.5rem)] font-bold leading-[1.05] tracking-tight text-white motion-safe:animate-[heroIn_900ms_var(--ease-out-soft)]"
              aria-live="polite"
            >
              {current?.title}
            </p>
            <h1 className="mt-4 max-w-2xl text-2xl font-semibold text-white md:text-[2rem]">{heading}</h1>
            {sub ? <p className="mt-3 max-w-xl text-lg text-white/80">{sub}</p> : null}
          </div>
          {slides.length > 1 ? (
            <ol className="hidden gap-1 lg:grid" aria-label="Slides">
              {slides.map((s, n) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => setI(n)}
                    aria-current={n === i}
                    className={cn('group flex w-56 items-center gap-3 py-1.5 text-left text-sm transition-colors', n === i ? 'text-white' : 'text-white/55 hover:text-white')}
                  >
                    <span className="relative h-px flex-1 overflow-hidden bg-white/25">
                      <span className={cn('absolute inset-y-0 left-0 bg-white', n === i ? (paused || reduced ? 'w-full' : 'w-full origin-left motion-safe:animate-[heroBar_6500ms_linear]') : 'w-0')} />
                    </span>
                    <span className="w-28 truncate">{s.title}</span>
                  </button>
                </li>
              ))}
            </ol>
          ) : null}
        </div>
      </div>
      {children}
      <style>{`@keyframes heroIn{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}}@keyframes heroBar{from{transform:scaleX(0)}to{transform:scaleX(1)}}`}</style>
    </section>
  );
}
