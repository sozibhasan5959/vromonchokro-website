'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Sparkles, X } from 'lucide-react';
import { Img } from './Img';
import { CopyCode } from './CopyCode';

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

type Labels = { cta: string; later: string; close: string; copy: string; copied: string; special: string };

const STORE = 'vc-popup-seen';

/**
 * Offer chosen in ERP > Offers ("Show as popup after the logo intro").
 * Waits for the logo intro to finish, shows once per browser for each offer version,
 * auto-closes after `seconds` (0 = stays until closed). The timer pauses while the
 * pointer is over the card.
 */
export function OfferPopup({ offer, seconds, labels }: { offer: PopupOffer; seconds: number; labels: Labels }) {
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [paused, setPaused] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const left = useRef(seconds * 1000);
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      if (localStorage.getItem(STORE) === offer.key || sessionStorage.getItem('vc-popup-off')) return;
    } catch { /* private mode: show anyway */ }
    if (/\/(booking|track)\//.test(location.pathname)) return;
    const html = document.documentElement;
    let timer = 0;
    const show = () => { timer = window.setTimeout(() => setOpen(true), 450); };
    if (!document.getElementById('vc-intro') || html.classList.contains('vc-intro-seen')) {
      show();
      return () => clearTimeout(timer);
    }
    const mo = new MutationObserver(() => {
      if (html.classList.contains('vc-intro-seen')) { mo.disconnect(); show(); }
    });
    mo.observe(html, { attributes: true, attributeFilter: ['class'] });
    return () => { mo.disconnect(); clearTimeout(timer); };
  }, [offer.key]);

  const close = () => {
    try { localStorage.setItem(STORE, offer.key); } catch { /* ignore */ }
    setLeaving(true);
    window.setTimeout(() => { setOpen(false); setLeaving(false); }, 260);
  };

  useEffect(() => {
    if (!open) return;
    try { localStorage.setItem(STORE, offer.key); } catch { /* ignore */ }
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

  if (!open) return null;
  const Cta = offer.external ? 'a' : Link;

  return (
    <div className={`vc-popup fixed inset-0 z-[90] grid place-items-center p-4 ${leaving ? 'vc-popup-out' : ''}`} data-testid="offer-popup">
      <button type="button" aria-label={labels.close} tabIndex={-1} onClick={close} className="vc-popup-scrim absolute inset-0 bg-forest-950/70 backdrop-blur-[3px]" />
      <div
        role="dialog" aria-modal="true" aria-labelledby="vc-popup-title"
        onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
        className="vc-popup-card relative w-full max-w-[26rem] overflow-hidden rounded-[1.75rem] bg-white shadow-[0_30px_80px_-20px_rgba(4,24,17,.65)] ring-1 ring-black/5"
      >
        <div className="relative h-48 sm:h-56">
          <Img src={offer.image} alt="" sizes="420px" className="absolute inset-0 bg-forest-900" />
          <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,rgba(18,21,48,.1),rgba(18,21,48,.15)_45%,rgba(18,21,48,.85))]" />
          <span className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold uppercase tracking-[.14em] text-white ring-1 ring-white/30 backdrop-blur">
            <Sparkles aria-hidden className="size-3.5 text-amber-300" />{labels.special}
          </span>
          {offer.badge ? (
            <span className="vc-popup-badge absolute -bottom-5 right-5 rounded-2xl bg-ember-600 px-4 py-2.5 font-display text-2xl font-bold leading-none text-white shadow-lg shadow-ember-700/30 ring-4 ring-white">{offer.badge}</span>
          ) : null}
        </div>
        <button ref={closeRef} type="button" onClick={close} aria-label={labels.close} data-testid="offer-popup-close"
          className="absolute right-3 top-3 grid size-9 place-items-center rounded-full bg-black/35 text-white ring-1 ring-white/30 backdrop-blur transition hover:bg-black/55 focus-visible:outline-2 focus-visible:outline-white">
          <X aria-hidden className="size-4.5" />
        </button>

        <div className="px-6 pb-6 pt-7">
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
        </div>
        {seconds > 0 ? (
          <div aria-hidden className="absolute inset-x-0 bottom-0 h-1 bg-sand-100">
            <div ref={bar} className="h-full origin-left bg-gradient-to-r from-ember-600 to-amber-500" />
          </div>
        ) : null}
      </div>
    </div>
  );
}
