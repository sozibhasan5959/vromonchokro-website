'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Monitor, Smartphone, Tablet } from 'lucide-react';
import { useAdmin } from './AdminProvider';

type Live = { count: number; pages: { path: string; name: string; n: number }[]; people: { visitor: string; ip: string; path: string; name: string; device: string; browser: string; source: string | null; seconds: number }[] };
const ago = (s: number) => (s < 60 ? `${s} sec` : s < 3600 ? `${Math.floor(s / 60)} min` : `${Math.floor(s / 3600)} h`);
export const DeviceIcon = ({ device }: { device: string }) => { const I = device === 'phone' ? Smartphone : device === 'tablet' ? Tablet : Monitor; return <I className="size-4 shrink-0 text-ink-500" aria-label={device} />; };

/** People on the website this moment, page by page. Asks the server again every 10 seconds while the tab is open. */
export function LiveVisitors({ start }: { start: Live }) {
  const { api } = useAdmin();
  const [d, setD] = useState(start);
  const [lost, setLost] = useState(false);
  useEffect(() => {
    let on = true;
    const load = () => { if (document.visibilityState === 'visible') api<Live>('/api/erp/analytics').then((x) => { if (on) { setD(x); setLost(false); } }).catch(() => on && setLost(true)); };
    const t = setInterval(load, 10_000);
    document.addEventListener('visibilitychange', load);
    return () => { on = false; clearInterval(t); document.removeEventListener('visibilitychange', load); };
  }, [api]);
  const top = Math.max(1, ...d.pages.map((p) => p.n));
  return (
    <section className="mb-6 rounded-xl border border-ink-100 bg-white p-5" data-testid="live-visitors">
      <div className="grid gap-6 lg:grid-cols-[11rem_minmax(0,1fr)_minmax(0,1.2fr)]">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold text-ink-700"><span className="relative flex size-2.5"><span className={`absolute inline-flex size-full rounded-full bg-emerald-500 ${d.count ? 'motion-safe:animate-ping' : ''} opacity-60`} /><span className="relative inline-flex size-2.5 rounded-full bg-emerald-600" /></span>On the website now</p>
          <p className="mt-1 text-6xl font-bold text-forest-950" data-testid="live-count" aria-live="polite">{d.count}</p>
          <p className="text-xs text-ink-500">{lost ? 'No connection. Trying again…' : 'Updates by itself every 10 seconds'}</p>
        </div>
        <div className="min-w-0">
          <h2 className="mb-2 text-sm font-semibold text-ink-700">Which page they are on</h2>
          {d.pages.length ? (
            <ul className="space-y-2" data-testid="live-pages">
              {d.pages.slice(0, 8).map((p) => (
                <li key={p.path} className="text-sm">
                  <div className="flex justify-between gap-3"><span className="truncate text-ink-900" title={p.path}>{p.name}</span><b className="tabular-nums">{p.n}</b></div>
                  <span className="mt-1 block h-1.5 rounded-full bg-sand-100"><span className="block h-full rounded-full bg-forest-700" style={{ width: `${(p.n / top) * 100}%` }} /></span>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-ink-500">Nobody is on the website right now.</p>}
        </div>
        <div className="min-w-0">
          <h2 className="mb-2 text-sm font-semibold text-ink-700">Who</h2>
          <ul className="max-h-64 space-y-2 overflow-y-auto text-sm" data-testid="live-people">
            {d.people.map((p) => (
              <li key={p.visitor} className="flex items-start gap-2"><DeviceIcon device={p.device} />
                <span className="min-w-0 flex-1"><Link href={`/erp/analytics?visitor=${p.visitor}`} className="break-all font-mono text-xs font-semibold text-forest-800 hover:underline">{p.ip}</Link><span className="block truncate text-xs text-ink-500">{p.name}{p.source ? ` · from ${p.source}` : ''}</span></span>
                <span className="shrink-0 text-xs text-ink-500">{ago(p.seconds)}</span></li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

type Point = { key: string; label: string; visitors: number; views: number };
/** Visitors over time: one bar per hour, day or month, with the exact numbers on hover, focus or in the table. */
export function VisitChart({ points, unit }: { points: Point[]; unit: 'hour' | 'day' | 'month' }) {
  const [at, setAt] = useState<number | null>(null);
  const max = Math.max(0, ...points.map((p) => p.visitors));
  const pow = 10 ** Math.floor(Math.log10(Math.max(max, 1)));
  const step = max <= 4 ? 1 : ([1, 2, 5, 10].find((k) => (k * pow) / 2 >= max / 4) || 10) * pow / 2;
  const s = Math.max(1, Math.ceil(step));
  const top = Math.max(s, Math.ceil(max / s) * s);
  const ticks = Array.from({ length: Math.round(top / s) + 1 }, (_, i) => i * s);
  const every = Math.max(1, Math.ceil(points.length / 8));
  const p = at === null ? null : points[at];
  return (
    <figure className="m-0" data-testid="visit-chart">
      <div className="flex gap-2">
        <div className="relative h-56 w-9 shrink-0 text-right text-xs tabular-nums text-ink-500" aria-hidden>{ticks.map((t) => <span key={t} className="absolute right-0 translate-y-1/2" style={{ bottom: `${(t / top) * 100}%` }}>{t.toLocaleString('en-IN')}</span>)}</div>
        <div className="relative h-56 min-w-0 flex-1" onMouseLeave={() => setAt(null)}>
          {ticks.map((t) => <span key={t} aria-hidden className={`absolute inset-x-0 border-t ${t ? 'border-ink-100/70' : 'border-ink-300'}`} style={{ bottom: `${(t / top) * 100}%` }} />)}
          <div className="absolute inset-0 flex">
            {points.map((x, i) => (
              <button key={x.key} type="button" onMouseEnter={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)} onClick={() => setAt(i)} aria-label={`${x.label}: ${x.visitors} visitors, ${x.views} pages opened`}
                className={`flex h-full min-w-0 flex-1 cursor-default items-end justify-center px-px outline-offset-0 ${at === i ? 'bg-forest-100/50' : ''}`}>
                <span className={`block w-full max-w-6 rounded-t ${at === i ? 'bg-forest-950' : 'bg-forest-700'}`} style={{ height: `${(x.visitors / top) * 100}%`, minHeight: x.visitors ? 2 : 0 }} />
              </button>
            ))}
          </div>
          {p && at !== null ? (
            <div role="status" className="pointer-events-none absolute top-0 z-10 whitespace-nowrap rounded-lg bg-white px-3 py-2 text-sm shadow-lg ring-1 ring-ink-100" style={{ left: `${((at + 0.5) / points.length) * 100}%`, transform: `translateX(${at / points.length > 0.6 ? '-105%' : '5%'})` }}>
              <b className="text-forest-950">{p.visitors.toLocaleString('en-IN')} visitor{p.visitors === 1 ? '' : 's'}</b><span className="block text-xs text-ink-500">{p.views.toLocaleString('en-IN')} pages opened</span><span className="block text-xs text-ink-500">{p.label}</span>
            </div>
          ) : null}
        </div>
      </div>
      <div className="ml-11 mt-1.5 flex text-[11px] text-ink-500" aria-hidden>{points.map((x, i) => <span key={x.key} className="relative h-4 min-w-0 flex-1">{i % every === 0 ? <span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap">{unit === 'day' ? x.label.replace(/^\w+,? /, '') : x.label}</span> : null}</span>)}</div>
    </figure>
  );
}
