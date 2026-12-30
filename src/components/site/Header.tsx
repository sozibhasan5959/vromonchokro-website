'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, Globe, Menu, MessageCircle, Phone, UserRound, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { lp, type Locale } from '@/lib/i18n';

export type NavItem = { id: number; label: string; badge?: string; url: string; newTab?: boolean; children: NavItem[] };

type Props = {
  locale: Locale;
  items: NavItem[];
  phone: string;
  whatsapp: string;
  brand: string;
  logo?: string;
  bookUrl?: string;
  showTrack?: boolean;
  labels: { menu: string; close: string; planTrip: string; track: string; call: string; whatsapp: string; language: string; languageCode: string; skip: string };
};

function switchLocalePath(pathname: string, to: Locale): string {
  const neutral = pathname === '/bn' ? '/' : pathname.startsWith('/bn/') ? pathname.slice(3) : pathname;
  return lp(to, neutral);
}

function Badge({ text }: { text?: string }) {
  if (!text) return null;
  return <span className="ml-1.5 rounded bg-ember-600 px-1.5 py-[3px] text-[0.6rem] font-bold uppercase leading-none tracking-wider text-white">{text}</span>;
}

const navText = 'whitespace-nowrap px-2 py-2 text-[0.95rem] font-semibold text-white/90 hover:text-white min-[1360px]:px-2.5 min-[1440px]:px-3 min-[1440px]:text-base min-[1700px]:px-4 min-[1700px]:text-[1.06rem]';

/**
 * A menu with sub links. Opens on mouse-over or click, and closes by itself: when the mouse leaves, on scroll,
 * on a click anywhere else, after a link is chosen, and with Esc.
 */
function Dropdown({ item, locale, active, isActive }: { item: NavItem; locale: Locale; active: boolean; isActive: (url: string) => boolean }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLLIElement>(null);
  const clicked = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const close = useCallback(() => { clearTimeout(timer.current); clicked.current = false; setOpen(false); }, []);

  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => { if (!root.current?.contains(e.target as Node)) close(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { close(); root.current?.querySelector('button')?.focus(); } };
    const from = window.scrollY;
    const scroll = () => { if (Math.abs(window.scrollY - from) > 8) close(); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', key);
    window.addEventListener('scroll', scroll, { passive: true });
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', key);
      window.removeEventListener('scroll', scroll);
    };
  }, [open, close]);
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <li ref={root} className="relative"
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') { clearTimeout(timer.current); setOpen(true); } }}
      onPointerLeave={(e) => { if (e.pointerType === 'mouse') { clearTimeout(timer.current); timer.current = setTimeout(close, 160); } }}>
      <button type="button" aria-expanded={open} aria-controls={`nav-${item.id}`} className={cn('flex items-center gap-1', navText, active && 'text-white')}
        // Mouse-over has already opened it, so the first click keeps it open and the next one closes it.
        onClick={() => { if (open && clicked.current) close(); else { clicked.current = true; setOpen(true); } }}>
        {item.label}<Badge text={item.badge} />
        <ChevronDown aria-hidden className={cn('size-4 transition-transform', open && 'rotate-180')} />
      </button>
      <ul id={`nav-${item.id}`} hidden={!open} className="absolute left-0 top-full min-w-52 rounded-xl border border-sand-200 bg-white p-2 shadow-xl">
        {item.children.map((c) => (
          <li key={c.id}>
            <Link prefetch={false} href={lp(locale, c.url)} onClick={close} className={cn('block rounded-lg px-3.5 py-2.5 text-[0.95rem] font-medium text-ink-700 hover:bg-forest-50 hover:text-forest-800', isActive(c.url) && 'bg-forest-50 text-forest-800')}>
              {c.label}
            </Link>
          </li>
        ))}
      </ul>
    </li>
  );
}

export function Header({ locale, items, phone, whatsapp, brand, logo, labels, bookUrl = '/book', showTrack = true }: Props) {
  const bookHref = /^https:/.test(bookUrl) ? bookUrl : lp(locale, bookUrl);
  const pathname = usePathname() || '/';
  const [open, setOpen] = useState(false);
  const menuBtn = useRef<HTMLButtonElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const [panelTop, setPanelTop] = useState(60);

  useEffect(() => { setOpen(false); }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        menuBtn.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open]);

  const isActive = (url: string) => {
    const target = lp(locale, url);
    return target === pathname || (url !== '/' && pathname.startsWith(target));
  };
  const other: Locale = locale === 'bn' ? 'en' : 'bn';
  const trackHref = lp(locale, '/booking/track');

  return (
    <>
      <a href="#main" className="sr-only z-[60] rounded bg-white px-4 py-2 text-forest-900 focus:not-sr-only focus:fixed focus:left-4 focus:top-4">{labels.skip}</a>
      <header ref={headerRef} className="sticky top-0 z-50 border-b border-white/10 bg-forest-900 text-white shadow-[0_6px_20px_-12px_rgba(0,0,0,.45)]">
        <div className="container-wide flex h-[3.75rem] items-center gap-3 xl:h-16">
          <Link prefetch={false} href={lp(locale, '/')} className="shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white" aria-label={brand}>
            <Image src={logo || '/brand/logo-white.png'} unoptimized={!!logo} alt={brand} width={180} height={76} priority className="h-10 w-auto xl:h-11" />
          </Link>

          <nav aria-label="Main" className="mx-auto hidden xl:block">
            <ul className="flex items-center">
              {items.map((item) => item.children.length ? (
                <Dropdown key={item.id} item={item} locale={locale} isActive={isActive} active={isActive(item.url) || item.children.some((c) => isActive(c.url))} />
              ) : (
                <li key={item.id}>
                  <Link
                    href={lp(locale, item.url)}
                    aria-current={isActive(item.url) ? 'page' : undefined}
                    target={item.newTab ? '_blank' : undefined}
                    className={cn('relative flex items-center', navText, isActive(item.url) && 'text-white after:absolute after:inset-x-2 after:-bottom-0.5 after:h-[3px] after:rounded-full after:bg-ember-500 min-[1360px]:after:inset-x-2.5 min-[1440px]:after:inset-x-3')}
                  >
                    {item.label}<Badge text={item.badge} />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="ml-auto flex items-center gap-1 sm:gap-2 xl:ml-0">
            <Link href={switchLocalePath(pathname, other)} hrefLang={other} lang={other} prefetch={false} className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/25 px-3 text-sm font-semibold text-white hover:border-white/60 hover:bg-white/10">
              <Globe aria-hidden className="size-4 text-forest-200" />{labels.language}
            </Link>
            {showTrack ? (
              <Link prefetch={false} href={trackHref} aria-label={labels.track} title={labels.track} aria-current={isActive('/booking/track') ? 'page' : undefined} className="grid size-10 shrink-0 place-items-center rounded-full text-white hover:bg-white/10">
                <UserRound aria-hidden className="size-[1.35rem]" />
              </Link>
            ) : null}
            <Link prefetch={false} href={bookHref} className="hidden whitespace-nowrap rounded-lg bg-ember-600 px-4 py-2 text-[0.95rem] font-bold text-white shadow-sm transition-colors hover:bg-ember-700 sm:block min-[1440px]:px-5">
              {labels.planTrip}
            </Link>
            <button
              ref={menuBtn}
              type="button"
              onClick={() => { setPanelTop(Math.round(headerRef.current?.getBoundingClientRect().bottom ?? 60)); setOpen(!open); }}
              aria-expanded={open}
              aria-controls="mobile-nav"
              className="grid size-11 place-items-center rounded-lg text-white hover:bg-white/10 xl:hidden"
            >
              {open ? <X aria-hidden className="size-6" /> : <Menu aria-hidden className="size-6" />}
              <span className="sr-only">{open ? labels.close : labels.menu}</span>
            </button>
          </div>
        </div>

        {/* Mobile navigation */}
        <div id="mobile-nav" hidden={!open} style={{ top: panelTop }} className="fixed inset-x-0 bottom-0 overflow-y-auto bg-white xl:hidden">
          <nav aria-label="Mobile" className="container-x py-4">
            <ul className="divide-y divide-sand-200">
              {items.map((item) => (
                <li key={item.id}>
                  {item.children.length ? (
                    <details className="group">
                      <summary className="flex cursor-pointer list-none items-center justify-between py-4 text-lg font-semibold text-ink-900">
                        <span className="flex items-center">{item.label}<Badge text={item.badge} /></span>
                        <ChevronDown aria-hidden className="size-5 transition-transform group-open:rotate-180" />
                      </summary>
                      <ul className="pb-3 pl-4">
                        {item.children.map((c) => (
                          <li key={c.id}>
                            <Link prefetch={false} href={lp(locale, c.url)} onClick={() => setOpen(false)} className="block py-2.5 text-ink-700">{c.label}</Link>
                          </li>
                        ))}
                      </ul>
                    </details>
                  ) : (
                    <Link prefetch={false} href={lp(locale, item.url)} onClick={() => setOpen(false)} aria-current={isActive(item.url) ? 'page' : undefined} className={cn('flex items-center py-4 text-lg font-semibold text-ink-900', isActive(item.url) && 'text-forest-800')}>
                      {item.label}<Badge text={item.badge} />
                    </Link>
                  )}
                </li>
              ))}
            </ul>
            <div className="mt-6 grid gap-3">
              <Link prefetch={false} href={bookHref} className="rounded-lg bg-ember-600 px-4 py-3 text-center font-semibold text-white">{labels.planTrip}</Link>
              {showTrack ? <Link prefetch={false} href={trackHref} className="flex items-center justify-center gap-2 rounded-xl border border-sand-200 py-3 font-semibold text-ink-900"><UserRound aria-hidden className="size-4" />{labels.track}</Link> : null}
              <div className="grid grid-cols-2 gap-3">
                <a href={`tel:${phone}`} className="flex items-center justify-center gap-2 rounded-xl border border-sand-200 py-3 font-semibold text-ink-900"><Phone aria-hidden className="size-4" />{labels.call}</a>
                <a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 rounded-xl border border-sand-200 py-3 font-semibold text-ink-900"><MessageCircle aria-hidden className="size-4" />{labels.whatsapp}</a>
              </div>
            </div>
          </nav>
        </div>
      </header>
    </>
  );
}
