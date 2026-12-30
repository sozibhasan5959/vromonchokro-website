'use client';

import { CImage } from './CImage';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';
import { HeroVideoBg } from './HeroVideoBg';
import type { HeroVideo } from '@/lib/hero';

type Slide = { id: number; title: string; image: string };
type Show = { badge: boolean; heading: boolean; sub: boolean; search: boolean; dots: boolean };
const ALL: Show = { badge: true, heading: true, sub: true, search: true, dots: true };

/**
 * Cinematic hero: crossfading photography with the place name set very large.
 * Autoplay pauses on hover/focus and is off entirely for reduced-motion users.
 */
export function HeroSlider({ slides, heading, sub, badge, children, video, poster, overlay = 45, speed = 6.5, show = ALL }: {
  slides: Slide[]; heading: string; sub?: string | null; badge?: string; children?: React.ReactNode;
  /** When set, a muted looping video covers the hero instead of the photos. */
  video?: HeroVideo | null; poster?: string | null; overlay?: number; speed?: number; show?: Show;
}) {
  if (video) slides = [];
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
  }, []);

  useEffect(() => {
    if (paused || reduced || slides.length < 2) return;
    const id = setTimeout(() => setI((n) => (n + 1) % slides.length), Math.round(speed * 1000));
    return () => clearTimeout(id);
  }, [i, paused, reduced, slides.length, speed]);

  return (
    <section
      aria-roledescription={video ? undefined : 'carousel'}
      data-hero={video ? 'video' : 'photos'}
      aria-label={heading}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      // Photo, headline and search box fit in one screen under the header, on a 15" laptop as well as on a large monitor.
      className="relative isolate flex flex-col justify-center bg-forest-950 pb-10 pt-10 text-center text-white md:pb-12 md:pt-10 lg:min-h-[min(calc(100svh-4rem),46rem)] min-[1920px]:min-h-[min(calc(100svh-4rem),58rem)]"
    >
      {video ? <HeroVideoBg video={video} poster={poster} className="-z-20" /> : null}
      <div className="absolute inset-0 -z-20 overflow-hidden">
        {slides.map((s, n) => (
          <div key={s.id} aria-hidden={n !== i} className={cn('absolute inset-0 transition-opacity duration-[1400ms] ease-out', n === i ? 'opacity-100' : 'opacity-0')}>
            <CImage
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
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-forest-950/60 via-forest-950/45 to-forest-950/70" style={{ opacity: Math.min(1, Math.max(0, overlay / 45)) }} />
      {overlay > 45 ? <div className="absolute inset-0 -z-10 bg-forest-950" style={{ opacity: (overlay - 45) / 100 }} /> : null}
      <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-24 bg-gradient-to-t from-paper to-transparent" />

      <div className="container-x">
        {show.badge && badge ? (
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/15 px-4 py-1.5 text-sm font-medium text-white backdrop-blur">
            <span aria-hidden className="size-1.5 rounded-full bg-ember-500" />
            {badge}
          </p>
        ) : null}
        {/* Hidden headline stays for search engines and screen readers. */}
        <h1 className={show.heading ? 'mx-auto max-w-4xl text-[2.4rem] font-bold leading-[1.08] text-white drop-shadow-[0_2px_18px_rgb(0_0_0/0.35)] md:text-[clamp(3rem,4.6vw,5rem)]' : 'sr-only'}>{heading}</h1>
        {show.sub && sub ? <p className="mx-auto mt-4 max-w-2xl text-base text-white/90 drop-shadow-[0_1px_10px_rgb(0_0_0/0.3)] md:text-lg">{sub}</p> : null}
      </div>
      {show.search ? <div className="mt-7 md:mt-9">{children}</div> : <div aria-hidden className="h-24 md:h-40" />}
      {show.dots && slides.length > 1 ? (
        <div className="mt-6 flex justify-center gap-2" aria-label="Slides">
          {slides.map((s, n) => (
            <button key={s.id} type="button" onClick={() => setI(n)} aria-current={n === i} aria-label={s.title}
              className={cn('h-1.5 rounded-full transition-all', n === i ? 'w-8 bg-ember-600' : 'w-1.5 bg-sand-300 hover:bg-ink-300')} />
          ))}
        </div>
      ) : null}
    </section>
  );
}
