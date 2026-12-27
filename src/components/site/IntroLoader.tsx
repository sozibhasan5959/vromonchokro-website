import { HOME_PATH, type Welcome } from '@/lib/welcome';
import { IntroScene } from './IntroScene';

/**
 * Brand intro shown while a page loads: on every full page load / refresh, once per visit, or never
 * (ERP > Logo animation & popup, also how long, which style and on which pages). Never on a guest's own booking and
 * payment pages: nobody paying should wait for it. Moving between pages inside the site never replays it.
 * The page underneath is already server-rendered, so this never delays content or SEO: it is an overlay that fades
 * out via CSS alone (no JS needed), can be skipped with a click or Escape, and is skipped entirely for
 * reduced-motion users. The inline script runs before paint and hides it on later page views.
 */
const script = (w: Welcome) => `(function(){var d=document.documentElement;function off(){d.classList.add('vc-intro-seen')}try{if(sessionStorage.getItem('vc-intro-off')||(${w.intro_mode === 'session'}&&sessionStorage.getItem('vc-intro'))){off();return}if(/\\/(booking\\/[a-f0-9]{32}|track)/.test(location.pathname)||(${w.intro_pages === 'home'}&&!new RegExp('${HOME_PATH}').test(location.pathname))){off();return}sessionStorage.setItem('vc-intro','1')}catch(e){}var el=document.getElementById('vc-intro');if(!el)return;function done(){off();removeEventListener('keydown',k)}function k(e){if(e.key==='Escape')done()}el.addEventListener('click',done);addEventListener('keydown',k);setTimeout(done,${Math.round(w.intro_seconds * 1000) + 100})})();`;

export function IntroLoader({ label, welcome, logo }: { label: string; welcome: Welcome; logo?: string }) {
  if (welcome.intro_mode === 'off') return null;
  return (
    <>
      <IntroScene id="vc-intro" seconds={welcome.intro_seconds} look={welcome.intro_style} label={label} logo={logo} />
      <script dangerouslySetInnerHTML={{ __html: script(welcome) }} />
    </>
  );
}
