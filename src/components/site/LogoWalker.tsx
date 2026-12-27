import { cn } from '@/lib/cn';
import type { IntroStyle } from '@/lib/welcome';

/**
 * The brand logo, animated: the hiker steps off the logo, walks in from the left over the
 * mountain range and (in "intro" mode) settles back into his place, completing the logo.
 * "loop" keeps him crossing left → right, for the search overlay.
 *
 * Pure markup + CSS (see .vc-walk* in globals.css): it renders on the server and starts
 * moving before any JavaScript loads. The stage is drawn at the logo's native 180×82 px so
 * CSS motion-path coordinates match the artwork, then scaled with --s.
 */
export function LogoWalker({ mode = 'loop', look = 'full', scale, className, alt }: { mode?: 'loop' | 'intro'; look?: IntroStyle; scale?: number; className?: string; alt: string }) {
  return (
    <div role="img" aria-label={alt} className={cn('vc-walk', mode === 'intro' && 'vc-walk-intro', look === 'simple' && 'vc-walk-simple', className)} style={scale ? ({ '--s': scale } as React.CSSProperties) : undefined}>
      <div className="vc-walk-stage">
        {/* Logo without the hiker: mountains, rule and wordmark. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logo-scene.png" alt="" width={180} height={76} className="vc-walk-scene" />
        {/* The peak hidden behind the hiker in the original artwork. */}
        <svg className="vc-walk-fill" viewBox="0 0 180 82" aria-hidden>
          <g fill="none" stroke="#fff" strokeWidth="1.1" strokeLinejoin="round" strokeLinecap="round">
            <path d="M66 51 L78 41 L84 36 L90 41 L95 38 L101 32" />
            <path d="M84 36 L81 44 M84 36 L87 45 M95 38 L93 46 M78 41 L76 47" strokeWidth=".7" />
          </g>
        </svg>
        <div className="vc-walker" aria-hidden>
          <svg viewBox="0 0 22 30" width="26" height="35">
            <g fill="#fff">
              <rect x="2.6" y="6" width="7.6" height="10.5" rx="2.8" />{/* backpack */}
              <circle cx="13.2" cy="3.4" r="2.7" />
              <rect x="8.6" y="6.2" width="6.2" height="10.4" rx="2.6" transform="rotate(8 11.7 11.4)" />
            </g>
            <g className="vc-leg vc-leg-b" stroke="#fff" strokeWidth="2.7" strokeLinecap="round" fill="none"><path d="M11.6 16 L12.4 22.2 L11.6 28.2 L13.6 28.4" /></g>
            <g className="vc-leg vc-leg-a" stroke="#fff" strokeWidth="2.7" strokeLinecap="round" fill="none"><path d="M11.6 16 L12.4 22.2 L11.6 28.2 L13.6 28.4" /></g>
            <g className="vc-arm" stroke="#fff" strokeLinecap="round" fill="none">
              <path d="M13 8.4 L16.6 12.6" strokeWidth="2.2" />
              <path d="M16.6 9.6 L20.4 29" strokeWidth="1.1" />{/* trekking pole */}
            </g>
          </svg>
        </div>
        {/* Full logo fades in when the intro walk ends. */}
        {mode === 'intro' ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src="/brand/logo-intro-full.png" alt="" width={180} height={76} className="vc-walk-full" />
        ) : null}
        {mode === 'intro' && look === 'full' ? (
          <>
            {/* Golden light sweeping over the artwork beside the hiker (masked to the logo's shape). */}
            <div className="vc-walk-gloss" aria-hidden />
            <div className="vc-walk-glow" aria-hidden />
            {/* A small flock crossing the sky above the hills. */}
            <svg className="vc-birds" viewBox="0 0 180 82" aria-hidden>
              {[
                { x: 0, y: 12, s: 1.55, d: 0 },
                { x: -16, y: 5, s: 1.25, d: 0.12 },
                { x: -26, y: 17, s: 1.1, d: 0.22 },
                { x: -40, y: 9, s: 0.9, d: 0.34 },
              ].map((b, i) => (
                <g key={i} className="vc-bird" style={{ '--bx': `${b.x}px`, '--by': `${b.y}px`, '--bs': b.s, animationDelay: `calc(${0.35 + b.d}s * var(--vk, 1))` } as React.CSSProperties}>
                  <path className="vc-wing" d="M0 0.6 Q2.2 -2.4 5 0.8 Q7.8 -2.4 10 0.6" fill="none" stroke="#fff" strokeWidth="1.25" strokeLinejoin="round" strokeLinecap="round" style={{ animationDelay: `${b.d * 2}s` }} />
                </g>
              ))}
            </svg>
          </>
        ) : null}
      </div>
    </div>
  );
}
