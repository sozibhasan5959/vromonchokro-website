'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BellRing, Volume2, X } from 'lucide-react';
import { useAdmin } from './AdminProvider';
import { keepPushAlive, playChimes, setBadge, unlockAudio } from '@/lib/erp-app';

type Item = { id: number; kind: string; booking_id: number | null; url: string; title: string; sub: string; total: number; created_at: string };
/** Popup heading per kind; a mix gets a plain "new alerts" heading. */
const HEAD: Record<string, [one: string, many: string]> = {
  booking: ['নতুন বুকিং এসেছে', 'টি নতুন বুকিং'], payment: ['পেমেন্ট জমা হয়েছে', 'টি পেমেন্ট জমা হয়েছে'], assign: ['আপনাকে কাজ দেওয়া হয়েছে', 'টি কাজ আপনাকে দেওয়া হয়েছে'],
  task: ['আপনাকে নতুন টাস্ক দেওয়া হয়েছে', 'টি নতুন টাস্ক'], task_update: ['টাস্কের আপডেট এসেছে', 'টি টাস্ক আপডেট'], dream: ['স্বপ্নের ট্যুর রিকোয়েস্ট', 'টি স্বপ্নের ট্যুর আপডেট'],
  reset: ['PIN / পাসওয়ার্ড', 'টি PIN / পাসওয়ার্ড খবর'],
};

const money = (n: number) => `৳${Math.round(n).toLocaleString('en-IN')}`;
const bnNum = (n: number) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
function when(s: string) {
  const d = new Date(s.replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return s;
  const today = new Date().toDateString() === d.toDateString();
  return d.toLocaleString('en-GB', today ? { hour: 'numeric', minute: '2-digit', hour12: true } : { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
}

/**
 * Alerts (paid bookings, payments, work given to you) inside the ERP (web and installed app): a chime per booking and a popup.
 * Bookings that came while nobody was looking (overnight, say) chime one after another the next time the ERP opens.
 * Checks every 15 s, and at once when a push arrives. A booking stays "unseen" until its popup was really shown.
 */
export function BookingAlerts({ bookings = true }: { bookings?: boolean }) {
  const { api } = useAdmin();
  const [items, setItems] = useState<Item[]>([]);
  const [missed, setMissed] = useState(false);
  const [needTap, setNeedTap] = useState(0);
  const shown = useRef(0);
  const unseen = useRef<number>(0);
  const busy = useRef(false);
  const first = useRef(true);
  const baseTitle = useRef('');

  const markSeen = useCallback(async () => {
    const top = unseen.current;
    if (!top) return;
    unseen.current = 0;
    setBadge(0);
    if (baseTitle.current) document.title = baseTitle.current;
    await api('/api/erp/notify/feed', { body: { seen: top } }).catch(() => { unseen.current = Math.max(unseen.current, top); });
  }, [api]);

  const ring = useCallback(async (n: number) => {
    if (await playChimes(n)) { setNeedTap(0); await markSeen(); return; }
    setNeedTap((x) => x + n);
  }, [markSeen]);

  const check = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const r = (await api('/api/erp/notify/feed')) as { items: Item[] };
      const fresh = r.items.filter((i) => i.id > shown.current);
      const isFirst = first.current;
      first.current = false;
      if (!fresh.length) return;
      shown.current = Math.max(...fresh.map((i) => i.id));
      unseen.current = Math.max(unseen.current, shown.current);
      setItems((prev) => [...[...fresh].reverse(), ...prev].slice(0, 20));
      setMissed(isFirst && fresh.length > 0);
      if (!baseTitle.current) baseTitle.current = document.title.replace(/^\(\d+\)\s*/, '');
      document.title = `(${fresh.length}) ${baseTitle.current}`;
      setBadge(fresh.length);
      await ring(fresh.length);
    } catch { /* offline or signed out: try again next time */ } finally { busy.current = false; }
  }, [api, ring]);

  useEffect(() => {
    // Automated tests of other ERP screens switch the popup off for their browser tab.
    try { if (sessionStorage.getItem('vc-alerts-off') || localStorage.getItem('vc-alerts-off')) return; } catch { /* storage blocked */ }
    check();
    keepPushAlive(api);
    let t = window.setInterval(check, 15_000);
    const vis = () => {
      window.clearInterval(t);
      t = window.setInterval(check, document.hidden ? 45_000 : 15_000);
      if (!document.hidden) check();
    };
    const onMsg = (e: MessageEvent) => {
      if (e.data?.type === 'booking') { check(); window.setTimeout(check, 3000); }
      if (e.data?.type === 'open' && typeof e.data.url === 'string' && e.data.url.startsWith(location.origin)) location.href = e.data.url;
    };
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('online', check);
    navigator.serviceWorker?.addEventListener('message', onMsg);
    return () => {
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('online', check);
      navigator.serviceWorker?.removeEventListener('message', onMsg);
    };
  }, [api, check]);

  // Sound was blocked (no tap on the page yet): the first tap anywhere plays the waiting chimes.
  useEffect(() => {
    if (!needTap) return;
    const go = async () => {
      if (!(await unlockAudio())) return;
      const n = needTap;
      setNeedTap(0);
      await playChimes(n);
      await markSeen();
    };
    window.addEventListener('pointerdown', go, { once: true });
    window.addEventListener('keydown', go, { once: true });
    return () => { window.removeEventListener('pointerdown', go); window.removeEventListener('keydown', go); };
  }, [needTap, markSeen]);

  const close = () => { setItems([]); setMissed(false); setNeedTap(0); markSeen(); };
  if (!items.length) return null;
  const many = items.length > 1;
  const kinds = new Set(items.map((i) => i.kind));
  const more = kinds.size === 1 && kinds.has('reset') ? { href: '/erp/users#reset-requests', text: 'রিকোয়েস্ট দেখুন' }
    : !bookings || (!kinds.has('booking') && !kinds.has('payment')) ? { href: '/erp/tasks', text: 'আমার কাজ দেখুন' } : { href: '/erp/bookings', text: 'সব বুকিং দেখুন' };
  const head = kinds.size === 1 ? HEAD[items[0].kind] || HEAD.booking : (['নতুন নোটিফিকেশন', 'টি নতুন নোটিফিকেশন'] as const);

  return (
    <div role="alertdialog" aria-labelledby="ba-title" data-testid="booking-alert"
      className="fixed inset-x-3 top-3 z-[110] mx-auto max-w-md animate-[baIn_.45s_cubic-bezier(.2,.9,.3,1.2)] overflow-hidden rounded-2xl border border-white/10 bg-forest-950/95 text-white shadow-2xl shadow-black/30 backdrop-blur sm:left-auto sm:right-5 sm:top-5 sm:mx-0 sm:w-[400px]">
      <div className="flex items-start gap-3 px-4 pb-3 pt-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-amber-400 text-forest-950">
          <BellRing className="size-5 origin-top animate-[baRing_1.2s_ease-in-out_2]" />
        </span>
        <div className="min-w-0 flex-1">
          <p id="ba-title" className="text-[15px] font-bold leading-snug">
            {missed && many ? `আপনি না থাকাকালীন ${bnNum(items.length)}${head[1]}` : many ? `${bnNum(items.length)}${head[1]}` : head[0]}
          </p>
          <p className="text-[12px] text-white/60">ভ্রমণচক্র ERP · এইমাত্র</p>
        </div>
        <button type="button" onClick={close} aria-label="বন্ধ করুন" data-testid="booking-alert-close" className="-mr-1 rounded-full p-1.5 text-white/60 hover:bg-white/10 hover:text-white"><X className="size-4" /></button>
      </div>
      <ul className="max-h-[50dvh] divide-y divide-white/8 overflow-y-auto border-t border-white/8">
        {items.map((b) => (
          <li key={b.id}>
            <Link href={b.url} onClick={close} data-testid="booking-alert-item" className="flex items-center gap-3 px-4 py-2.5 hover:bg-white/6">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{b.title}</p>
                <p className="truncate text-[12px] text-white/55">{b.sub} · {when(b.created_at)}</p>
              </div>
              {b.total > 0 ? <span className="shrink-0 text-sm font-bold text-amber-300">{money(b.total)}</span> : null}
            </Link>
          </li>
        ))}
      </ul>
      {needTap ? (
        <button type="button" data-testid="booking-alert-tap" className="flex w-full items-center justify-center gap-2 border-t border-white/8 bg-amber-400 px-4 py-2.5 text-sm font-semibold text-forest-950">
          <Volume2 className="size-4" /> শব্দ শুনতে যেকোনো জায়গায় ট্যাপ করুন
        </button>
      ) : (
        <div className="flex gap-2 border-t border-white/8 px-4 py-2.5">
          <Link href={more.href} onClick={close} className="flex-1 rounded-lg bg-white px-3 py-2 text-center text-sm font-semibold text-forest-950 hover:bg-sand-100">{more.text}</Link>
          <button type="button" onClick={close} className="rounded-lg px-3 py-2 text-sm font-semibold text-white/80 hover:bg-white/10">ঠিক আছে</button>
        </div>
      )}
    </div>
  );
}
