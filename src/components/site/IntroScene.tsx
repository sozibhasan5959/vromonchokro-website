import type { IntroStyle } from '@/lib/welcome';
import { LogoWalker } from './LogoWalker';

/**
 * The animation itself, for the website and the preview in the ERP. The walk is slowed down or sped up to fit
 * `seconds` (up to about 5: slower looks stuck), and in a longer intro the finished logo stays with a soft light over it.
 */
export function IntroScene({ id, seconds, look, label, logo, onClick }: { id?: string; seconds: number; look: IntroStyle; label: string; logo?: string; onClick?: () => void }) {
  const vars = {
    '--vk': Number(Math.min(seconds / 3, 1.7).toFixed(3)), '--vi': `${seconds}s`, '--vf': `${Math.min(0.5, seconds / 6).toFixed(2)}s`,
  } as React.CSSProperties;
  return (
    <div id={id} className="vc-intro" style={vars} aria-hidden="true" data-look={look} onClick={onClick}>
      <div className="flex flex-col items-center gap-6">
        {look === 'simple' && logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo} alt="" className="vc-intro-own h-32 w-auto max-w-[80vw] object-contain md:h-44" />
        ) : <LogoWalker mode="intro" look={look} alt="" className="[--s:2.5] max-md:[--s:1.9] max-sm:[--s:1.5]" />}
        <div className="h-0.5 w-48 overflow-hidden rounded-full bg-white/15">
          <div className="vc-intro-bar h-full w-full origin-left bg-ember-600" />
        </div>
        <p className="sr-only">{label}</p>
      </div>
    </div>
  );
}
