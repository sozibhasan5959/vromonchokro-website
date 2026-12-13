import { cn } from '@/lib/cn';
import { LOGO_PARTS as P, LOGO_VIEWBOX } from './logo-paths';

/**
 * The brand logo drawn from the original vector artwork and animated with CSS only
 * (see .vcl-* in globals.css), so it renders on the server and moves before any JavaScript loads.
 *
 * "intro" (first-load overlay), about 2.8 s:
 *   sunrise glow behind the range → the rule draws out from the centre → the letters rise
 *   into place → the two ranges lift from behind the rule → the hiker climbs up onto the
 *   summit and plants his poles → the red letter glows → a golden light sweeps across.
 * "loop" (search overlay): the finished logo with a soft light passing over it.
 *
 * Every element ends exactly where it sits in the real logo, so the final frame is the logo.
 */
export function LogoWalker({ mode = 'loop', scale, className, alt }: { mode?: 'loop' | 'intro'; scale?: number; className?: string; alt: string }) {
  const id = mode === 'intro' ? 'vcli' : 'vcll';
  const letters: [keyof typeof P, number][] = [['l1', 0], ['l2', 1], ['l2b', 1], ['red', 2], ['l4', 3], ['l5', 4]];
  return (
    <div role="img" aria-label={alt} className={cn('vcl', mode === 'intro' ? 'vcl-intro' : 'vcl-loop', className)} style={scale ? ({ '--s': scale } as React.CSSProperties) : undefined}>
      <svg viewBox={LOGO_VIEWBOX} aria-hidden overflow="visible">
        <defs>
          {/* Above the rule: the ranges and the hiker come up from behind it. */}
          <clipPath id={`${id}-up`}><rect x="-20" y="-60" width="234" height="111.6" /></clipPath>
          {/* The letters' band: they rise into it from below. */}
          <clipPath id={`${id}-dn`}><rect x="-20" y="49" width="234" height="34" /></clipPath>
          <clipPath id={`${id}-all`}>
            {Object.keys(P).map((k) => <path key={k} d={P[k as keyof typeof P]} />)}
          </clipPath>
          <radialGradient id={`${id}-sun`} cx="50%" cy="50%" r="50%">
            <stop offset="0" stopColor="#ffd98a" stopOpacity=".55" />
            <stop offset=".45" stopColor="#f3b562" stopOpacity=".18" />
            <stop offset="1" stopColor="#f3b562" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${id}-sheen`} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#ffe7b0" stopOpacity="0" />
            <stop offset=".42" stopColor="#ffd27a" stopOpacity=".55" />
            <stop offset=".5" stopColor="#fff6dc" stopOpacity="1" />
            <stop offset=".58" stopColor="#ffd27a" stopOpacity=".55" />
            <stop offset="1" stopColor="#ffe7b0" stopOpacity="0" />
          </linearGradient>
        </defs>

        {mode === 'intro' ? <ellipse className="vcl-sun" cx="96" cy="36" rx="70" ry="44" fill={`url(#${id}-sun)`} /> : null}

        <g clipPath={`url(#${id}-up)`}>
          <path className="vcl-mt vcl-mt-l" fill="#fff" d={P.mtl} />
          <path className="vcl-mt vcl-mt-r" fill="#fff" d={P.mtr} />
          <g className="vcl-hiker-wrap"><path className="vcl-hiker" fill="#fff" d={P.hiker} /></g>
        </g>

        <rect className="vcl-rule" x="1" y="49.2" width="190" height="2.3" fill="#fff" />
        <g clipPath={`url(#${id}-dn)`}>
          {letters.map(([k, i]) => (
            k === 'red'
              ? <g key={k} className="vcl-red"><path className="vcl-letter" style={{ '--i': i } as React.CSSProperties} fill="#ed1c24" d={P.red} /></g>
              : <path key={k} className="vcl-letter" style={{ '--i': i } as React.CSSProperties} fill="#fff" d={P[k]} />
          ))}
        </g>

        {/* Golden light passing over the artwork. */}
        <g clipPath={`url(#${id}-all)`}><rect className="vcl-sheen" x="-70" y="0" width="60" height="82" fill={`url(#${id}-sheen)`} /></g>

        {mode === 'intro' ? (
          <g className="vcl-birds">
            {[
              { x: 0, y: 12, s: 1.35, d: 0 },
              { x: -13, y: 6, s: 1.1, d: 0.1 },
              { x: -22, y: 16, s: 0.95, d: 0.2 },
            ].map((b, i) => (
              <g key={i} className="vcl-bird" style={{ '--bx': `${b.x}px`, '--by': `${b.y}px`, '--bs': b.s, animationDelay: `${1.45 + b.d}s` } as React.CSSProperties}>
                <path className="vcl-wing" d="M0 0.6 Q2.2 -2.2 5 0.8 Q7.8 -2.2 10 0.6" fill="none" stroke="#fff" strokeWidth="1.1" strokeLinejoin="round" strokeLinecap="round" style={{ animationDelay: `${b.d * 2}s` }} />
              </g>
            ))}
          </g>
        ) : null}
      </svg>
    </div>
  );
}
