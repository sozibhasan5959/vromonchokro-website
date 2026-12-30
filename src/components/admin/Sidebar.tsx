'use client';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  LayoutDashboard, Inbox, Mail, Users2, Map, CalendarDays, MapPin, Stamp, Hotel, Ship, Newspaper, Tags, FileText,
  LayoutTemplate, PanelsTopLeft, GalleryHorizontal, MessageSquareQuote, HelpCircle, Images, FolderOpen, Menu as MenuIcon, Settings,
  ChevronDown, Search, Rocket, ArrowRightLeft, UserCog, History, DatabaseBackup, KeyRound, LogOut, X, ExternalLink, CalendarCheck, CalendarPlus, Wallet, CreditCard, Type, TicketPercent, Heart, Receipt, Contact, ListChecks, UsersRound, CalendarRange,
  ConciergeBell, Fingerprint, Palette, Clapperboard, ChartColumn, BedDouble, Bot, MessagesSquare, TrendingUp, BellRing, Sparkles, Route, Activity, Eraser, Gauge,
} from 'lucide-react';
import { appSignOut } from '@/lib/erp-app';
import { cn } from '@/lib/cn';
import { useAdmin } from './AdminProvider';

type Item = { href: string; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number };
export type NavGroup = { title: string; items: Item[] };

const ICONS = {
  dashboard: LayoutDashboard, enquiries: Inbox, messages: Mail, subscribers: Users2, tours: Map, events: CalendarDays, destinations: MapPin,
  visas: Stamp, resorts: Hotel, houseboats: Ship, blog: Newspaper, 'blog-categories': Tags, pages: FileText, 'home-sections': LayoutTemplate,
  'hero-slides': GalleryHorizontal, testimonials: MessageSquareQuote, faqs: HelpCircle, gallery: Images, media: FolderOpen, menu: MenuIcon,
  settings: Settings, 'page-seo': Search, seo: Rocket, bookings: CalendarCheck, 'new-booking': CalendarPlus, payments: Wallet, 'payment-settings': CreditCard, assistant: Bot, 'ai-chats': MessagesSquare, 'site-text': Type, redirects: ArrowRightLeft, users: UserCog, logs: History, backup: DatabaseBackup, account: KeyRound,
  offers: TicketPercent, memories: Heart, expenses: Receipt, customers: Contact, services: ConciergeBell, attendance: Fingerprint, customize: Palette, welcome: Clapperboard, reports: ChartColumn, rooms: BedDouble,
  tasks: ListChecks, team: UsersRound, availability: CalendarRange, sales: TrendingUp, notifications: BellRing, dream: Sparkles, plans: Route, analytics: Activity, cleanup: Eraser, results: Gauge, cms: PanelsTopLeft,
} as const;
const FOLDED = ['Travel content', 'Blog & pages', 'Offers & memories', 'Homepage', 'Site'];
export type IconKey = keyof typeof ICONS;

export function Sidebar({ groups }: { groups: { title: string; items: { href: string; label: string; icon: IconKey; badge?: number }[] }[] }) {
  const path = usePathname();
  const { me, api } = useAdmin();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const [find, setFind] = useState('');
  // Long parts that are opened now and then start folded; what a person folds or opens is remembered on this device.
  const [folded, setFolded] = useState<Record<string, boolean>>({});
  useEffect(() => { try { setFolded(JSON.parse(localStorage.getItem('vc-menu') || '{}')); } catch { /* blocked storage */ } }, []);
  const fold = (t: string, v: boolean) => setFolded((f) => { const n = { ...f, [t]: v }; try { localStorage.setItem('vc-menu', JSON.stringify(n)); } catch { /* blocked storage */ } return n; });

  const hrefs = groups.flatMap((g) => g.items.map((i) => i.href));
  const matches = (href: string) => (href === '/erp' ? path === '/erp' : path === href || path.startsWith(href + '/'));
  // The most specific link wins: /erp/assistant/chats is not also "AI assistant", /erp/bookings/new is not "Bookings".
  const isActive = (href: string) => matches(href) && !hrefs.some((h) => h.length > href.length && h.startsWith(href + '/') && matches(h));
  async function signOut() {
    await appSignOut(api);
    await api('/api/erp/auth/logout', { method: 'POST' }).catch(() => {});
    window.location.href = '/erp/login';
  }

  const count = hrefs.length;
  const nav = (
    <nav aria-label="ERP" className="flex-1 space-y-6 overflow-y-auto px-3 pb-6">
      {count > 12 ? <label className="flex items-center gap-2 rounded-md bg-white/8 px-3 focus-within:bg-white/12"><Search className="size-4 shrink-0 text-white/50" /><input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a section" aria-label="Find a section" className="w-full bg-transparent py-2 text-sm text-white outline-none placeholder:text-white/50" /></label> : null}
      {groups.map((g) => {
        const q = find.trim().toLowerCase();
        const items = q ? g.items.filter((i) => `${i.label} ${g.title}`.toLowerCase().includes(q)) : g.items;
        if (!items.length) return null;
        const shut = !q && count > 12 && (folded[g.title] ?? FOLDED.includes(g.title)) && !g.items.some((i) => isActive(i.href));
        const waiting = shut ? g.items.reduce((s, i) => s + (i.badge || 0), 0) : 0;
        return (
        <div key={g.title}>
          {count > 12 ? <button type="button" onClick={() => fold(g.title, !shut)} aria-expanded={!shut} className="flex w-full items-center gap-2 rounded px-3 pb-2 text-left text-xs font-semibold text-white/50 hover:text-white">{g.title}{waiting ? <span className="rounded-full bg-ember-600 px-1.5 text-[11px] font-bold text-white">{waiting}</span> : null}<ChevronDown className={cn('ml-auto size-3.5 transition', shut && '-rotate-90')} /></button> : <p className="px-3 pb-2 text-xs font-semibold text-white/50">{g.title}</p>}
          <ul className="space-y-0.5" hidden={shut}>
            {items.map((it) => {
              const Icon = ICONS[it.icon];
              const active = isActive(it.href);
              return (
                <li key={it.href}>
                  <Link href={it.href} aria-current={active ? 'page' : undefined} className={cn('flex items-center gap-3 rounded-md px-3 py-2 text-sm transition', active ? 'bg-white/12 font-semibold text-white' : 'text-white/70 hover:bg-white/6 hover:text-white')}>
                    <Icon className="size-4 shrink-0" />
                    <span className="flex-1">{it.label}</span>
                    {it.badge ? <span className="rounded-full bg-ember-600 px-1.5 text-[11px] font-bold text-white">{it.badge}</span> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
        );
      })}
    </nav>
  );

  const shell = (
    <div className="flex h-full flex-col bg-forest-950 text-white">
      <div className="flex items-center justify-between px-6 py-5">
        <Link href="/erp" className="flex items-center gap-3"><Image src="/brand/logo-white.png" alt="ভ্রমণচক্র" width={96} height={40} /><span className="rounded bg-white/10 px-2 py-0.5 text-xs font-bold tracking-[0.2em]">ERP</span></Link>
        <button type="button" className="rounded p-1 text-white/70 lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu"><X className="size-5" /></button>
      </div>
      {nav}
      <div className="border-t border-white/10 p-4 text-sm">
        <p className="truncate font-semibold">{me.name}</p>
        <p className="truncate text-xs capitalize text-white/50">{me.role.replace('_', ' ')}</p>
        <div className="mt-3 flex gap-2">
          <a href="/" target="_blank" className="inline-flex items-center gap-1.5 rounded-md bg-white/8 px-2.5 py-1.5 text-xs hover:bg-white/15"><ExternalLink className="size-3.5" />View site</a>
          <button type="button" onClick={signOut} className="inline-flex items-center gap-1.5 rounded-md bg-white/8 px-2.5 py-1.5 text-xs hover:bg-white/15"><LogOut className="size-3.5" />Sign out</button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <header className="sticky top-0 z-30 flex items-center justify-between bg-forest-950 px-4 py-3 lg:hidden">
        <button type="button" onClick={() => setOpen(true)} className="rounded p-1 text-white" aria-label="Open menu" aria-expanded={open}><MenuIcon className="size-6" /></button>
        <span className="flex items-center gap-2"><Image src="/brand/logo-white.png" alt="ভ্রমণচক্র" width={90} height={38} /><span className="rounded bg-white/10 px-1.5 py-0.5 text-[0.65rem] font-bold tracking-[0.2em] text-white">ERP</span></span>
        <span className="w-8" />
      </header>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 lg:block">{shell}</aside>
      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="ERP menu">
          <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85vw]">{shell}</div>
        </div>
      ) : null}
    </>
  );
}
