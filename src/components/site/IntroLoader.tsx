import { LogoWalker } from './LogoWalker';

/**
 * Brand intro shown while a page loads: on every full page load / refresh (default), once per visit,
 * or never (Settings > Logo intro). Moving between pages inside the site never replays it.
 * The page underneath is already server-rendered, so this never delays content or SEO:
 * it is an overlay that ends after ~3s via CSS alone (no JS needed). With JavaScript the finished
 * logo then flies into the header logo's place while the backdrop fades. It can be
 * skipped with a click or Escape, and is skipped entirely for reduced-motion users.
 * The inline script runs before paint and hides it on later page views.
 */
const script = (mode: string) => `(function(){var d=document.documentElement;try{if(sessionStorage.getItem('vc-intro-off')||(${mode === 'session' ? 'true' : 'false'}&&sessionStorage.getItem('vc-intro'))){d.classList.add('vc-intro-seen');return}sessionStorage.setItem('vc-intro','1')}catch(e){}var el=document.getElementById('vc-intro');if(!el)return;d.classList.add('vc-intro-js');function fly(){var lg=el.querySelector('.vcl'),to=document.querySelector('header img');if(!lg||!to)return;var a=lg.getBoundingClientRect(),b=to.getBoundingClientRect();if(!b.width||!a.width||b.bottom<0)return;d.style.setProperty('--vc-fly','translate('+(b.left+b.width/2-a.left-a.width/2)+'px,'+(b.top+b.height/2-a.top-a.height/2)+'px) scale('+(b.width/a.width)+')');d.classList.add('vc-intro-flying')}function done(){d.classList.add('vc-intro-seen');d.classList.remove('vc-intro-js','vc-intro-flying');d.style.removeProperty('--vc-fly');removeEventListener('keydown',k)}function k(e){if(e.key==='Escape')done()}el.addEventListener('click',done);addEventListener('keydown',k);setTimeout(fly,2900);setTimeout(done,3700)})();`;

export function IntroLoader({ label, mode = 'every_load' }: { label: string; mode?: string }) {
  if (mode === 'off') return null;
  return (
    <>
      <div id="vc-intro" className="vc-intro" aria-hidden="true">
        <div className="vc-intro-bg" />
        <div className="relative flex flex-col items-center gap-6">
          <LogoWalker mode="intro" alt="" className="[--s:2.5] max-md:[--s:1.9] max-sm:[--s:1.5]" />
          <div className="vc-intro-bar h-0.5 w-48 overflow-hidden rounded-full bg-white/15">
            <div className="h-full w-full origin-left animate-[vcBar_2.9s_cubic-bezier(.4,0,.2,1)_forwards] bg-ember-600" />
          </div>
          <p className="sr-only">{label}</p>
        </div>
      </div>
      <script dangerouslySetInnerHTML={{ __html: script(mode) }} />
    </>
  );
}
