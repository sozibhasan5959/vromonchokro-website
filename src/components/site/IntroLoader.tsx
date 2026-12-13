import { LogoWalker } from './LogoWalker';

/**
 * Brand intro shown once per browser session on the first page a visitor opens.
 * The page underneath is already server-rendered, so this never delays content or SEO:
 * it is an overlay that fades out after ~2.5s via CSS alone (no JS needed), can be
 * skipped with a click or Escape, and is skipped entirely for reduced-motion users.
 * The inline script runs before paint and hides it on later page views.
 */
const SCRIPT = `(function(){var d=document.documentElement;try{if(sessionStorage.getItem('vc-intro')){d.classList.add('vc-intro-seen');return}sessionStorage.setItem('vc-intro','1')}catch(e){}var el=document.getElementById('vc-intro');if(!el)return;function done(){d.classList.add('vc-intro-seen');removeEventListener('keydown',k)}function k(e){if(e.key==='Escape')done()}el.addEventListener('click',done);addEventListener('keydown',k);setTimeout(done,3100)})();`;

export function IntroLoader({ label }: { label: string }) {
  return (
    <>
      <div id="vc-intro" className="vc-intro" aria-hidden="true">
        <div className="flex flex-col items-center gap-6">
          <LogoWalker mode="intro" alt="" className="[--s:2.5] max-md:[--s:1.9] max-sm:[--s:1.5]" />
          <div className="h-0.5 w-48 overflow-hidden rounded-full bg-white/15">
            <div className="h-full w-full origin-left animate-[vcBar_2.3s_cubic-bezier(.4,0,.2,1)_forwards] bg-forest-600" />
          </div>
          <p className="sr-only">{label}</p>
        </div>
      </div>
      <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />
    </>
  );
}
