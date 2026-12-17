'use client';
import { useEffect, useRef, useState } from 'react';
import { CImage } from './CImage';
import type { HeroVideo } from '@/lib/hero';
import { cn } from '@/lib/cn';

/**
 * Muted, looping, full-cover background video (YouTube or a video file).
 * The poster shows first; the video fades in once it is really playing, so there is no
 * black flash or player UI. Reduced-motion visitors keep the poster.
 */
export function HeroVideoBg({ video, poster, className }: { video: HeroVideo; poster?: string | null; className?: string }) {
  const [ready, setReady] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [posterOk, setPosterOk] = useState(true);
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    setReduced(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }, []);

  useEffect(() => {
    setReady(false);
    const v = ref.current;
    if (v) v.play?.().catch(() => {});
  }, [video]);

  const src = video.kind === 'youtube'
    ? `https://www.youtube-nocookie.com/embed/${video.id}?autoplay=1&mute=1&loop=1&playlist=${video.id}&controls=0&playsinline=1&rel=0&modestbranding=1&iv_load_policy=3&disablekb=1&fs=0&enablejsapi=0`
    : video.src;

  return (
    <div aria-hidden className={cn('absolute inset-0 overflow-hidden [container-type:size]', className)} data-testid="hero-video">
      {poster && posterOk ? <CImage src={poster} alt="" fill priority sizes="100vw" className="object-cover" onError={() => setPosterOk(false)} /> : null}
      {reduced ? null : video.kind === 'youtube' ? (
        <iframe
          key={video.id}
          src={src}
          title=""
          tabIndex={-1}
          allow="autoplay; encrypted-media; picture-in-picture"
          referrerPolicy="strict-origin-when-cross-origin"
          // YouTube shows its title bar for a moment after loading: keep it hidden until then.
          onLoad={() => window.setTimeout(() => setReady(true), 1800)}
          className={cn(
            'pointer-events-none absolute left-1/2 top-1/2 h-[max(100cqh,56.25cqw)] w-[max(100cqw,177.78cqh)] -translate-x-1/2 -translate-y-1/2 scale-[1.18] border-0 transition-opacity duration-[1500ms]',
            ready ? 'opacity-100' : 'opacity-0',
          )}
        />
      ) : (
        <video
          ref={ref}
          key={video.src}
          src={video.src}
          poster={poster || undefined}
          autoPlay muted loop playsInline preload="auto" disablePictureInPicture
          onPlaying={() => setReady(true)}
          className={cn('absolute inset-0 size-full object-cover transition-opacity duration-[1500ms]', ready ? 'opacity-100' : 'opacity-0')}
        />
      )}
    </div>
  );
}
