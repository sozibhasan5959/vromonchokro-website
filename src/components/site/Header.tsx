'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Menu, Phone, X, MessageCircle, Mail, Globe, ShieldCheck, UserRound } from 'lucide-react';
import { cn } from '@/lib/cn';
import { lp, type Locale } from '@/lib/i18n';

export type NavItem = { id: number; label: string; badge?: string; url: string; newTab?: boolean; children: NavItem[] };

type Props = {
  locale: Locale;
  items: NavItem[];
  phone: string;
  whatsapp: string;
  email?: string;
  brand: string;
  logo?: string;
  announcement?: { text: string; url?: string } | null;
  bookUrl?: string;
  showTrack?: boolean;
  labels: { menu: string; close: string; planTrip: string; track: string; admin: string; call: string; whatsapp: string; language: string; languageCode: string; skip: string };
};

function switchLocalePath(pathname: string, to: Locale): string {
  const neutral = pathname === '/bn' ? '/' : pathname.startsWith('/bn/') ? pathname.slice(3) : pathname;
  return lp(to, neutral);
}

function Badge({ text }: { text?: string }) {
  if (!text) return null;
  return <span className="ml-1.5 rounded bg-ember-600 px-1.5 py-[3px] text-[0.6rem] font-bold uppercase leading-none tracking-wider text-white 2xl:text-[0.64rem]">{text}</span>;
}

export function Header({ locale, items, phone, whatsapp, email, brand, logo, announcement, labels, bookUrl = '/book', showTrack = true }: Props) {
  const bookHref = /^https:/.test(bookUrl) ? bookUrl : lp(locale, bookUrl);
  const pathname = usePathname() || '/';
  const [open, setOpen] = useState(false);
  const [openSub, setOpenSub] = useState<number | null>(null);
  const menuBtn = useRef<HTMLButtonElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const [panelTop, setPanelTop] = useState(104);

  useEffect(() => {
    setOpen(false);
    setOpenSub(null);
  }, [pathname]);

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
  const offerLabel = locale === 'bn' ? 'অফার' : 'Offer';

  return (
    <>
      <a href="#main" className="sr-only z-[60] rounded bg-white px-4 py-2 text-forest-900 focus:not-sr-only focus:fixed focus:left-4 focus:top-4">{labels.skip}</a>
      {/* Top bar */}
      <div className="relative z-50 bg-forest-950 text-[0.82rem] text-forest-100 xl:text-[0.85rem]">
        <div className="container-wide flex h-9 items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-2.5">
            {announcement?.text ? (
              <>
                <span className="shrink-0 rounded-full bg-ember-600 px-2 py-0.5 text-[0.65rem] font-bold uppercase tracking-wider text-white">{offerLabel}</span>
                {announcement.url ? (
                  <Link prefetch={false} href={lp(locale, announcement.url)} className="truncate hover:text-white">{announcement.text}</Link>
                ) : (
                  <p className="truncate">{announcement.text}</p>
                )}
              </>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-4">
            {phone ? <a href={`tel:${phone}`} className="hidden items-center gap-1.5 font-semibold text-white hover:text-forest-200 md:flex"><Phone aria-hidden className="size-3.5 text-forest-200" />{phone}</a> : null}
            {email ? <a href={`mailto:${email}`} className="hidden items-center gap-1.5 hover:text-white lg:flex"><Mail aria-hidden className="size-3.5 text-forest-200" />{email}</a> : null}
            <a href="/erp/login" rel="nofollow" className="hidden items-center gap-1.5 border-l border-white/15 pl-4 font-medium hover:text-white lg:flex"><ShieldCheck aria-hidden className="size-3.5 text-forest-200" />{labels.admin}</a>
            <Link href={switchLocalePath(pathname, other)} hrefLang={other} lang={other} className="flex items-center gap-1.5 font-medium hover:text-white" prefetch={false}>
              <Globe aria-hidden className="size-3.5 text-forest-200" />{labels.language}
            </Link>
          </div>
        </div>
      </div>

      <header ref={headerRef} className="sticky top-0 z-50 border-b border-white/10 bg-forest-900 text-white shadow-[0_6px_20px_-12px_rgba(0,0,0,.45)]">
        <div className="container-wide flex h-[4.5rem] items-center gap-3 lg:h-20 xl:h-24">
          <Link prefetch={false} href={lp(locale, '/')} className="shrink-0 rounded-lg py-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white xl:py-2" aria-label={brand}>
            <Image src={logo || '/brand/logo-white.png'} unoptimized={!!logo} alt={brand} width={180} height={76} priority className="h-10 w-auto lg:h-12 xl:h-[3.4rem]" />
          </Link>

          <nav aria-label="Main" className="mx-auto hidden xl:block">
            <ul className="flex items-center">
              {items.map((item) => (
                <li key={item.id} className="group relative">
                  {item.children.length ? (
                    <>
                      <button
                        type="button"
                        aria-expanded={openSub === item.id}
                        onClick={() => setOpenSub(openSub === item.id ? null : item.id)}
                        className={cn('flex items-center gap-1 whitespace-nowrap px-2.5 py-2 text-[1rem] font-semibold text-white/90 hover:text-white min-[1360px]:px-3.5 min-[1360px]:text-[1.08rem] 2xl:px-[1.15rem] 2xl:text-[1.15rem]', (isActive(item.url) || item.children.some((c) => isActive(c.url))) && 'text-white')}
                      >
                        {item.label}<Badge text={item.badge} />
                        <ChevronDown aria-hidden className="size-4 transition-transform group-hover:rotate-180 2xl:size-[1.1rem]" />
                      </button>
                      <ul
                        className={cn(
                          'invisible absolute left-0 top-full min-w-52 translate-y-1 rounded-xl border border-sand-200 bg-white p-2 opacity-0 shadow-xl transition-all',
                          'group-hover:visible group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100',
                          openSub === item.id && 'visible translate-y-0 opacity-100',
                        )}
                      >
                        {item.children.map((c) => (
                          <li key={c.id}>
                            <Link prefetch={false} href={lp(locale, c.url)} className={cn('block rounded-lg px-3.5 py-2.5 text-[0.95rem] font-medium text-ink-700 hover:bg-forest-50 hover:text-forest-800', isActive(c.url) && 'bg-forest-50 text-forest-800')}>
                              {c.label}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <Link
                      href={lp(locale, item.url)}
                      aria-current={isActive(item.url) ? 'page' : undefined}
                      target={item.newTab ? '_blank' : undefined}
                      className={cn('relative flex items-center whitespace-nowrap px-2.5 py-2 text-[1rem] font-semibold text-white/90 hover:text-white min-[1360px]:px-3.5 min-[1360px]:text-[1.08rem] 2xl:px-[1.15rem] 2xl:text-[1.15rem]', isActive(item.url) && 'text-white after:absolute after:inset-x-2.5 after:-bottom-1 after:h-[3px] after:rounded-full after:bg-ember-500 min-[1360px]:after:inset-x-3.5 2xl:after:inset-x-[1.15rem]')}
                    >
                      {item.label}<Badge text={item.badge} />
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>

          <div className="ml-auto flex items-center gap-2 xl:ml-0">
            {showTrack ? <Link prefetch={false} href={lp(locale, '/booking/track')} className="hidden items-center gap-1.5 whitespace-nowrap px-2 py-2 text-[1.05rem] font-semibold text-white/90 hover:text-white min-[1680px]:flex">
              <UserRound aria-hidden className="size-[1.1rem]" />{labels.track}
            </Link> : null}
            <Link prefetch={false} href={bookHref} className="hidden whitespace-nowrap rounded-lg bg-ember-600 px-5 py-2.5 text-[0.95rem] font-bold text-white shadow-sm transition-colors hover:bg-ember-700 sm:block xl:px-6 xl:py-3 2xl:text-base">
              {labels.planTrip}
            </Link>
            <button
              ref={menuBtn}
              type="button"
              onClick={() => { setPanelTop(Math.round(headerRef.current?.getBoundingClientRect().bottom ?? 104)); setOpen(!open); }}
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
                            <Link prefetch={false} href={lp(locale, c.url)} className="block py-2.5 text-ink-700">{c.label}</Link>
                          </li>
                        ))}
                      </ul>
                    </details>
                  ) : (
                    <Link prefetch={false} href={lp(locale, item.url)} aria-current={isActive(item.url) ? 'page' : undefined} className={cn('flex items-center py-4 text-lg font-semibold text-ink-900', isActive(item.url) && 'text-forest-800')}>
                      {item.label}<Badge text={item.badge} />
                    </Link>
                  )}
                </li>
              ))}
            </ul>
            <div className="mt-6 grid gap-3">
              <Link prefetch={false} href={bookHref} className="rounded-lg bg-ember-600 px-4 py-3 text-center font-semibold text-white">{labels.planTrip}</Link>
              {showTrack ? <Link prefetch={false} href={lp(locale, '/booking/track')} className="flex items-center justify-center gap-2 rounded-xl border border-sand-200 py-3 font-semibold text-ink-900"><UserRound aria-hidden className="size-4" />{labels.track}</Link> : null}
              <div className="grid grid-cols-2 gap-3">
                <a href={`tel:${phone}`} className="flex items-center justify-center gap-2 rounded-xl border border-sand-200 py-3 font-semibold text-ink-900"><Phone aria-hidden className="size-4" />{labels.call}</a>
                <a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 rounded-xl border border-sand-200 py-3 font-semibold text-ink-900"><MessageCircle aria-hidden className="size-4" />{labels.whatsapp}</a>
              </div>
              <Link href={switchLocalePath(pathname, other)} hrefLang={other} lang={other} className="py-3 text-center text-forest-800 underline underline-offset-4" prefetch={false}>{labels.language}</Link>
            </div>
          </nav>
        </div>
      </header>
    </>
  );
}
