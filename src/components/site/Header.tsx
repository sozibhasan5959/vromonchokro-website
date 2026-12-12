'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Menu, Phone, X, MessageCircle } from 'lucide-react';
import { cn } from '@/lib/cn';
import { lp, type Locale } from '@/lib/i18n';

export type NavItem = { id: number; label: string; url: string; newTab?: boolean; children: NavItem[] };

type Props = {
  locale: Locale;
  items: NavItem[];
  phone: string;
  whatsapp: string;
  brand: string;
  announcement?: { text: string; url?: string } | null;
  labels: { menu: string; close: string; planTrip: string; call: string; whatsapp: string; language: string; languageCode: string; skip: string };
};

function switchLocalePath(pathname: string, to: Locale): string {
  const neutral = pathname === '/en' ? '/' : pathname.startsWith('/en/') ? pathname.slice(3) : pathname;
  return lp(to, neutral);
}

export function Header({ locale, items, phone, whatsapp, brand, announcement, labels }: Props) {
  const pathname = usePathname() || '/';
  const isHome = pathname === '/' || pathname === '/en';
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [openSub, setOpenSub] = useState<number | null>(null);
  const menuBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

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

  const solid = !isHome || scrolled || open;
  const isActive = (url: string) => {
    const target = lp(locale, url);
    return target === pathname || (url !== '/' && pathname.startsWith(target));
  };
  const other: Locale = locale === 'bn' ? 'en' : 'bn';

  return (
    <>
      <a href="#main" className="sr-only z-[60] rounded bg-white px-4 py-2 text-forest-900 focus:not-sr-only focus:fixed focus:left-4 focus:top-4">{labels.skip}</a>
      {announcement?.text ? (
        <div className="relative z-50 bg-forest-950 text-sm text-forest-100">
          <div className="container-x flex h-9 items-center justify-between gap-4">
            {announcement.url ? (
              <Link prefetch={false} href={lp(locale, announcement.url)} className="truncate hover:text-white">{announcement.text}</Link>
            ) : (
              <p className="truncate">{announcement.text}</p>
            )}
            <Link href={switchLocalePath(pathname, other)} hrefLang={other} lang={other} className="hidden shrink-0 font-medium hover:text-white sm:block" prefetch={false}>
              {labels.language}
            </Link>
          </div>
        </div>
      ) : null}

      <header
        className={cn(
          'sticky top-0 z-50 transition-colors duration-300',
          solid ? 'bg-forest-900 shadow-[0_1px_0_rgb(255_255_255/0.06)]' : 'bg-transparent',
          isHome && !solid && '-mb-[4.5rem] lg:-mb-20',
        )}
      >
        <div className="container-x flex h-[4.5rem] items-center gap-6 lg:h-20">
          <Link prefetch={false} href={lp(locale, '/')} className="shrink-0" aria-label={brand}>
            <Image src="/brand/logo-white.png" alt={brand} width={180} height={76} priority className="h-11 w-auto lg:h-[3.25rem]" />
          </Link>

          <nav aria-label="Main" className="ml-auto hidden lg:block">
            <ul className="flex items-center gap-1">
              {items.map((item) => (
                <li key={item.id} className="group relative">
                  {item.children.length ? (
                    <>
                      <button
                        type="button"
                        aria-expanded={openSub === item.id}
                        onClick={() => setOpenSub(openSub === item.id ? null : item.id)}
                        className={cn('flex items-center gap-1 rounded-md px-3 py-2 text-[0.97rem] font-medium text-white/90 hover:text-white', item.children.some((c) => isActive(c.url)) && 'text-white')}
                      >
                        {item.label}
                        <ChevronDown aria-hidden className="size-4 transition-transform group-hover:rotate-180" />
                      </button>
                      <ul
                        className={cn(
                          'invisible absolute left-0 top-full min-w-52 translate-y-1 rounded-[var(--radius-card)] bg-white p-2 opacity-0 shadow-xl transition-all',
                          'group-hover:visible group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100',
                          openSub === item.id && 'visible translate-y-0 opacity-100',
                        )}
                      >
                        {item.children.map((c) => (
                          <li key={c.id}>
                            <Link prefetch={false} href={lp(locale, c.url)} className={cn('block rounded-md px-3 py-2 text-ink-700 hover:bg-forest-50 hover:text-forest-900', isActive(c.url) && 'bg-forest-50 text-forest-900')}>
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
                      className={cn('relative block rounded-md px-3 py-2 text-[0.97rem] font-medium text-white/90 hover:text-white', isActive(item.url) && 'text-white after:absolute after:inset-x-3 after:-bottom-0.5 after:h-0.5 after:rounded-full after:bg-ember-500')}
                    >
                      {item.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>

          <div className="ml-auto flex items-center gap-2 lg:ml-2">
            <a href={`tel:${phone}`} className="hidden items-center gap-2 rounded-md px-2 py-2 text-sm font-medium text-white/90 hover:text-white xl:flex">
              <Phone aria-hidden className="size-4" />
              {phone}
            </a>
            <Link prefetch={false} href={lp(locale, '/plan-trip')} className="hidden rounded-md bg-ember-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-ember-700 sm:block">
              {labels.planTrip}
            </Link>
            <button
              ref={menuBtn}
              type="button"
              onClick={() => setOpen(!open)}
              aria-expanded={open}
              aria-controls="mobile-nav"
              className="grid size-11 place-items-center rounded-md text-white hover:bg-white/10 lg:hidden"
            >
              {open ? <X aria-hidden className="size-6" /> : <Menu aria-hidden className="size-6" />}
              <span className="sr-only">{open ? labels.close : labels.menu}</span>
            </button>
          </div>
        </div>

        {/* Mobile navigation */}
        <div id="mobile-nav" hidden={!open} className="fixed inset-x-0 bottom-0 top-[4.5rem] overflow-y-auto bg-forest-950 lg:hidden">
          <nav aria-label="Mobile" className="container-x py-6">
            <ul className="divide-y divide-white/10">
              {items.map((item) => (
                <li key={item.id}>
                  {item.children.length ? (
                    <details className="group">
                      <summary className="flex cursor-pointer list-none items-center justify-between py-4 text-lg font-medium text-white">
                        {item.label}
                        <ChevronDown aria-hidden className="size-5 transition-transform group-open:rotate-180" />
                      </summary>
                      <ul className="pb-3 pl-4">
                        {item.children.map((c) => (
                          <li key={c.id}>
                            <Link prefetch={false} href={lp(locale, c.url)} className="block py-2.5 text-forest-100">{c.label}</Link>
                          </li>
                        ))}
                      </ul>
                    </details>
                  ) : (
                    <Link prefetch={false} href={lp(locale, item.url)} aria-current={isActive(item.url) ? 'page' : undefined} className="block py-4 text-lg font-medium text-white">
                      {item.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
            <div className="mt-6 grid gap-3">
              <Link prefetch={false} href={lp(locale, '/plan-trip')} className="rounded-md bg-ember-600 px-4 py-3 text-center font-semibold text-white">{labels.planTrip}</Link>
              <div className="grid grid-cols-2 gap-3">
                <a href={`tel:${phone}`} className="flex items-center justify-center gap-2 rounded-md border border-white/20 py-3 text-white"><Phone aria-hidden className="size-4" />{labels.call}</a>
                <a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 rounded-md border border-white/20 py-3 text-white"><MessageCircle aria-hidden className="size-4" />{labels.whatsapp}</a>
              </div>
              <Link href={switchLocalePath(pathname, other)} hrefLang={other} lang={other} className="py-3 text-center text-forest-100 underline underline-offset-4" prefetch={false}>{labels.language}</Link>
            </div>
          </nav>
        </div>
      </header>
    </>
  );
}
