'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowRight, Sparkles, X } from 'lucide-react';
import { Img } from './Img';
import { CopyCode } from './CopyCode';
import { HOME_PATH, type PopupRepeat } from '@/lib/welcome';

export type PopupOffer = {
  key: string;
  title: string;
  subtitle?: string;
  badge?: string;
  image?: string | null;
  code?: string | null;
  href: string;
  external?: boolean;
  until?: string;
};

export type PopupItem = { title: string; image?: string | null; price?: string; from?: string; meta?: string; href: string };
/** Shown when no offer is set as popup: hand-picked (featured) packages, resorts and events. */
export type PopupPicks = { key: string; title: string; subtitle?: string; items: PopupItem[]; allHref: string; allLabel: string };

type Labels = { cta: string; later: string; close: string; copy: string; copied: string; special: string };

const STORE = 'vc-popup-seen';
const today = () => new Date().toLocaleDateString('en-CA');
/** Already shown to this visitor? Once per visit, once per day, or on every page load (ERP setting). */
function seen(key: string, repeat: PopupRepeat) {
  try {
    if (repeat === 'every') return false;
    return repeat === 'day' ? localStorage.getItem(STORE) === `${key}|${today()}` : sessionStorage.getItem(STORE) === key;
  } catch { return false; /* private mode: show anyway */ }
}
function remember(key: string) {
  try { sessionStorage.setItem(STORE, key); } catch { /* ignore */ }
  try { localStorage.setItem(STORE, `${key}|${today()}`); } catch { /* ignore */ }
}

/**
 * Welcome popup: the offer chosen in ERP > Offers ("Show as popup after the logo intro"), or else the highlighted
 * packages. Waits for the logo intro to finish and then `delay` seconds, shows as often as `repeat` says (again when
 * the offer changes) and closes after `seconds` (0 = stays until closed, null = 8 for an offer, 12 for packages).
 * The clock stops while the mouse is on the card. `preview` opens it at once in the ERP, where links do nothing.
 */
export function OfferPopup({ offer, picks, seconds: chosen, delay = 0.5, repeat = 'visit', homeOnly = false, labels, preview }: {
  offer?: PopupOffer; picks?: PopupPicks; seconds: number | null; delay?: number; repeat?: PopupRepeat; homeOnly?: boolean; labels: Labels; preview?: () => void;
}) {
  const seconds = chosen ?? (offer ? 8 : 12);
  const path = usePathname();
  const shown = useRef(false);
  const popKey = offer?.key || picks?.key || '';
  const [open, setOpen] = useState(!!preview);
  const [leaving, setLeaving] = useState(false);
  const [paused, setPaused] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const left = useRef(seconds * 1000);
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (preview || shown.current || seen(popKey, repeat)) return;
    try { if (sessionStorage.getItem('vc-popup-off')) return; } catch { /* private mode */ }
    if (homeOnly && !new RegExp(HOME_PATH).test(location.pathname)) return;
    if (/\/(booking|track|book)(\/|$)/.test(location.pathname)) return;
    const html = document.documentElement;
    let timer = 0;
    const show = () => { timer = window.setTimeout(() => { shown.current = true; setOpen(true); }, Math.max(100, delay * 1000)); };
    if (!document.getElementById('vc-intro') || html.classList.contains('vc-intro-seen')) {
      show();
      return () => clearTimeout(timer);
    }
    const mo = new MutationObserver(() => {
      if (html.classList.contains('vc-intro-seen')) { mo.disconnect(); show(); }
    });
    mo.observe(html, { attributes: true, attributeFilter: ['class'] });
    return () => { mo.disconnect(); clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [popKey, homeOnly ? path : '']);

  const close = () => {
    if (!preview) remember(popKey);
    setLeaving(true);
    window.setTimeout(() => { setOpen(false); setLeaving(false); preview?.(); }, 260);
  };

  useEffect(() => {
    if (!open) return;
    if (!preview) remember(popKey);
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Countdown with a progress bar; pauses on hover.
  useEffect(() => {
    if (!open || leaving || paused || seconds <= 0) return;
    const total = seconds * 1000;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      left.current -= now - last;
      last = now;
      if (bar.current) bar.current.style.transform = `scaleX(${Math.max(0, left.current / total)})`;
      if (left.current <= 0) { close(); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, leaving, paused, seconds]);

  if (!open || (!offer && !picks)) return null;
  const Cta = offer?.external ? 'a' : Link;

  return (
    <div className={`vc-popup fixed inset-0 z-[90] grid place-items-center p-4 ${leaving ? 'vc-popup-out' : ''}`} data-testid="offer-popup"
      onClickCapture={preview ? (e) => { if ((e.target as HTMLElement).closest('a')) { e.preventDefault(); e.stopPropagation(); close(); } } : undefined}>
      <button type="button" aria-label={labels.close} tabIndex={-1} onClick={close} className="vc-popup-scrim absolute inset-0 bg-forest-950/70 backdrop-blur-[3px]" />
      <div
        role="dialog" aria-modal="true" aria-labelledby="vc-popup-title"
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') setPaused(true); }} onPointerLeave={() => setPaused(false)}
        className={`vc-popup-card relative w-full ${offer ? 'max-w-[26rem]' : 'max-h-[calc(100dvh-2rem)] max-w-[52rem] overflow-y-auto'} overflow-hidden rounded-[1.75rem] bg-white shadow-[0_30px_80px_-20px_rgba(4,24,17,.65)] ring-1 ring-black/5`}
      >
        {offer ? <div className="relative h-48 sm:h-56">
          <Img src={offer.image} alt="" sizes="420px" className="absolute inset-0 bg-forest-900" />
          <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,rgba(18,21,48,.1),rgba(18,21,48,.15)_45%,rgba(18,21,48,.85))]" />
          <span className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold uppercase tracking-[.14em] text-white ring-1 ring-white/30 backdrop-blur">
            <Sparkles aria-hidden className="size-3.5 text-amber-300" />{labels.special}
          </span>
          {offer.badge ? (
            <span className="vc-popup-badge absolute -bottom-5 right-5 rounded-2xl bg-ember-600 px-4 py-2.5 font-display text-2xl font-bold leading-none text-white shadow-lg shadow-ember-700/30 ring-4 ring-white">{offer.badge}</span>
          ) : null}
        </div> : null}
        <button ref={closeRef} type="button" onClick={close} aria-label={labels.close} data-testid="offer-popup-close"
          className={`absolute right-3 top-3 z-10 grid size-10 place-items-center rounded-full transition focus-visible:outline-2 ${offer ? 'bg-black/35 text-white ring-1 ring-white/30 backdrop-blur hover:bg-black/55 focus-visible:outline-white' : 'bg-sand-100 text-ink-700 hover:bg-sand-200 focus-visible:outline-ember-600'}`}>
          <X aria-hidden className="size-4.5" />
        </button>

        {picks && !offer ? (
          <div className="p-5 sm:p-7">
            <h2 id="vc-popup-title" className="pr-10 font-display text-2xl font-bold leading-snug text-forest-900 sm:text-3xl">{picks.title}</h2>
            {picks.subtitle ? <p className="mt-1.5 text-[15px] text-ink-700">{picks.subtitle}</p> : null}
            <ul className="mt-5 grid gap-3 sm:grid-cols-3 sm:gap-4" data-testid="popup-picks">
              {picks.items.map((x) => (
                <li key={x.href}>
                  <Link href={x.href} onClick={close} className="group flex h-full gap-3 overflow-hidden rounded-2xl ring-1 ring-sand-200 transition hover:shadow-[0_18px_36px_-20px_rgba(18,21,48,.6)] hover:ring-forest-600 sm:flex-col sm:gap-0">
                    <Img src={x.image} alt="" sizes="(min-width:640px) 260px, 120px" className="aspect-square w-28 shrink-0 sm:aspect-[4/3] sm:w-full" imgClassName="transition duration-500 group-hover:scale-105" />
                    <span className="flex min-w-0 flex-1 flex-col justify-center py-2.5 pr-3 sm:justify-start sm:p-4">
                      <span className="line-clamp-2 font-bold leading-snug text-forest-950">{x.title}</span>
                      {x.meta ? <span className="mt-1 truncate text-xs text-ink-500">{x.meta}</span> : null}
                      {x.price ? <span className="mt-1.5 font-display text-lg font-bold tabular-nums text-ember-700 sm:mt-auto sm:pt-2">{x.from ? <span className="mr-1.5 font-sans text-xs font-medium text-ink-500">{x.from}</span> : null}{x.price}</span> : null}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <div className="mt-5 flex items-center justify-center gap-3">
              <Link href={picks.allHref} onClick={close} data-testid="offer-popup-cta" className="group inline-flex items-center justify-center gap-2 rounded-full bg-forest-800 px-6 py-3 font-semibold text-white shadow-md transition hover:bg-forest-900">{picks.allLabel}<ArrowRight aria-hidden className="size-4 transition group-hover:translate-x-0.5" /></Link>
              <button type="button" onClick={close} className="rounded-full px-4 py-3 text-sm font-semibold text-ink-500 transition hover:bg-sand-100 hover:text-ink-900">{labels.later}</button>
            </div>
          </div>
        ) : null}
        {offer ? <div className="px-6 pb-6 pt-7">
          <h2 id="vc-popup-title" className="font-display text-2xl font-bold leading-snug text-forest-900">{offer.title}</h2>
          {offer.subtitle ? <p className="mt-2 text-[15px] leading-relaxed text-ink-700">{offer.subtitle}</p> : null}
          {offer.code || offer.until ? (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              {offer.code ? <CopyCode code={offer.code} copyLabel={labels.copy} copiedLabel={labels.copied} /> : null}
              {offer.until ? <span className="text-xs font-medium text-ink-500">{offer.until}</span> : null}
            </div>
          ) : null}
          <div className="mt-5 flex items-center gap-3">
            <Cta href={offer.href} onClick={close} data-testid="offer-popup-cta" {...(offer.external ? { target: '_blank', rel: 'noopener' } : {})}
              className="group inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-forest-800 px-5 py-3 font-semibold text-white shadow-md transition hover:bg-forest-900">
              {labels.cta}<ArrowRight aria-hidden className="size-4 transition group-hover:translate-x-0.5" />
            </Cta>
            <button type="button" onClick={close} className="rounded-full px-4 py-3 text-sm font-semibold text-ink-500 transition hover:bg-sand-100 hover:text-ink-900">{labels.later}</button>
          </div>
        </div> : null}
        {seconds > 0 ? (
          <div aria-hidden className="absolute inset-x-0 bottom-0 h-1 bg-sand-100">
            <div ref={bar} className="h-full origin-left bg-gradient-to-r from-ember-600 to-amber-500" />
          </div>
        ) : null}
      </div>
    </div>
  );
}
