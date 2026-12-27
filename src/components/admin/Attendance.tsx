'use client';

import { dmy } from '@/lib/dates';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Fingerprint, Loader2, LocateFixed, LogOut, MapPin, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useAdmin } from './AdminProvider';
import { btn, inputCls } from './ui';

type Geo = { in_distance?: number | null; in_range?: number | null; out_distance?: number | null; out_range?: number | null; auto_out?: number; outside_since?: string | null; last_distance?: number | null };
type Row = ({ day: string; check_in: string; check_out: string | null; status: string; note: string | null } & Geo) | null;
export type OfficeSpot = { lat: number; lng: number; radius: number } | null;
const hm = (v?: string | null) => (v ? String(v).slice(11, 16) : '');
const fmt12 = (v?: string | null) => { if (!v) return ''; const [h, m] = hm(v).split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
const far = (m?: number | null) => (m === null || m === undefined ? '' : m < 1000 ? `${m} m` : `${(m / 1000).toFixed(1)} km`);

type Pos = { lat: number; lng: number; accuracy: number };
function locate(): Promise<Pos> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) { reject(new Error('This browser cannot share a location. Use Chrome or Safari on your phone.')); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.round(p.coords.accuracy) }),
      (e) => reject(new Error(e.code === 1 ? 'Location is blocked. Allow location for this site (lock icon next to the address), then try again.' : 'Could not get your location. Turn on GPS and try again.')),
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 15_000 });
  });
}

/** While someone is clocked in and the ERP is open: tells the server every few minutes whether they are at the office. */
export function OfficePing({ active }: { active: boolean }) {
  const { api, toast } = useAdmin();
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    let last = 0;
    const go = async () => {
      if (Date.now() - last < 60_000) return;
      // Never opens a permission question by itself.
      const p = await navigator.permissions?.query({ name: 'geolocation' }).catch(() => null);
      if (p && p.state !== 'granted') return;
      last = Date.now();
      try {
        const r = await api('/api/erp/attendance', { body: { action: 'ping', pos: await locate() } });
        if (r.closed) { toast('You were outside the office for more than an hour, so you are clocked out.', 'error'); router.refresh(); }
      } catch { /* no signal: next time */ }
    };
    void go();
    const t = setInterval(go, 5 * 60_000);
    const vis = () => { if (!document.hidden) void go(); };
    document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', vis); };
  }, [active, api, toast, router]);
  return null;
}

/** Dashboard card: tap when you reach the office and when you leave. */
export function AttendanceCard({ row, start, office }: { row: Row; start: string; office: OfficeSpot }) {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [busy, setBusy] = useState('');
  const [now, setNow] = useState('');
  useEffect(() => {
    const tick = () => setNow(new Date(Date.now() + 6 * 3600_000).toISOString().slice(11, 16));
    tick(); const t = setInterval(tick, 20_000); return () => clearInterval(t);
  }, []);
  async function act(action: 'in' | 'out') {
    setBusy(office ? 'locating' : 'saving');
    try {
      const pos = office ? await locate() : null;
      setBusy('saving');
      const r = await api('/api/erp/attendance', { body: { action, pos } });
      if (action === 'in' && r.row?.status === 'outside') toast('You are outside the office range. This does not count as attendance.', 'error');
      else toast(action === 'in' ? 'Attendance saved. Have a good day!' : 'Leaving time saved');
      router.refresh();
    } catch (e) { toast((e as Error).message, 'error'); }
    finally { setBusy(''); }
  }
  const outside = row?.status === 'outside';
  const away = !!row?.check_out && (!!Number(row.auto_out) || Number(row.out_range) === 0);
  const canIn = !row || (!!office && (outside || away));
  const red = 'inline-block rounded-md bg-ember-600 px-2 py-0.5 font-bold text-white';
  return (
    <section className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-ink-100 bg-gradient-to-r from-forest-900 to-forest-700 p-5 text-white" data-testid="attendance-card">
      <div className="flex min-w-0 items-center gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-white/10"><Fingerprint className="size-6" /></span>
        <div className="min-w-0">
          <p className="text-sm text-white/70">Attendance · office starts {start}</p>
          {!row ? <p className="text-lg font-bold">You have not checked in today</p>
            : <p className="text-lg font-bold" data-testid="attendance-today">In at {fmt12(row.check_in)}{row.status === 'late' ? <span className="ml-2 rounded-full bg-ember-500 px-2 py-0.5 text-xs">Late</span> : null}{row.check_out ? ` · Left at ${fmt12(row.check_out)}` : ''}</p>}
          <p className="mt-1.5 text-sm" data-testid="attendance-range">
            {!row ? (office ? <span className="text-white/80">Clock in at the office. Your location is checked (within {office.radius} m).</span> : null)
              : outside ? <span className={red}>Outside the office range · {far(row.in_distance)} away. Not counted as attendance.</span>
                : Number(row.auto_out) ? <span className={red}>Clocked out automatically: outside the office for more than 1 hour.</span>
                  : row.check_out && Number(row.out_range) === 0 ? <span className={red}>Clocked out outside the office range · {far(row.out_distance)} away</span>
                    : row.outside_since && !row.check_out ? <span className={red}>You left the office range at {fmt12(row.outside_since)}. After 1 hour you are clocked out.</span>
                      : Number(row.in_range) === 1 ? <span className="inline-flex items-center gap-1.5 rounded-md bg-white/15 px-2 py-0.5 font-semibold"><MapPin className="size-3.5" />Within the office range · counted</span> : null}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {canIn ? (
          <button type="button" disabled={!!busy} onClick={() => act('in')} className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 font-bold text-forest-900 shadow-lg hover:bg-sand-100">
            {busy ? <Loader2 className="size-5 animate-spin" /> : <Fingerprint className="size-5" />}{busy === 'locating' ? 'Checking location…' : row ? 'Clock in at the office' : <>I&apos;m in{now ? ` · ${now}` : ''}</>}
          </button>
        ) : null}
        {row && !row.check_out ? (
          <button type="button" disabled={!!busy} onClick={() => act('out')} className="inline-flex items-center gap-2 rounded-full border-2 border-white/70 px-5 py-2.5 font-bold hover:bg-white/10">
            {busy && !canIn ? <Loader2 className="size-5 animate-spin" /> : <LogOut className="size-5" />}{busy === 'locating' && !canIn ? 'Checking location…' : 'Leaving now'}
          </button>
        ) : row && !canIn ? <span className="rounded-full bg-white/10 px-4 py-2 text-sm">Done for today</span> : null}
      </div>
    </section>
  );
}

/** Admins: where the office is and how far away still counts. */
export function OfficeLocation({ office }: { office: OfficeSpot }) {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [open, setOpen] = useState(!office);
  const [place, setPlace] = useState(office ? `${office.lat}, ${office.lng}` : '');
  const [radius, setRadius] = useState(String(office?.radius || 150));
  const [busy, setBusy] = useState('');
  const send = async (key: string, body: Record<string, unknown>, msg: string) => {
    setBusy(key);
    try { await api('/api/erp/attendance', { body: { action: 'office', ...body } }); toast(msg); setOpen(!!body.remove); router.refresh(); } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(''); }
  };
  return (
    <section className={cn('mb-6 rounded-xl border p-5', office ? 'border-ink-100 bg-white' : 'border-amber-300 bg-amber-50')} data-testid="office-location">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3"><MapPin className="mt-0.5 size-5 shrink-0 text-forest-700" />
          <div><h2 className="font-semibold text-forest-950">{office ? 'Office location is set' : 'Set the office location'}</h2>
            <p className="text-sm text-ink-700">{office ? <>Attendance counts within <b>{office.radius} m</b> of <a className="underline" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps?q=${office.lat},${office.lng}`}>this point on the map</a>.</> : 'Until it is set, staff can clock in from anywhere.'}</p></div></div>
        {office ? <button type="button" className={btn.secondary} onClick={() => setOpen(!open)}>{open ? 'Close' : 'Change'}</button> : null}
      </div>
      {open ? (
        <form className="mt-4 grid gap-3 sm:grid-cols-[1fr_9rem_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); void send('save', { place, radius: Number(radius) }, 'Office location saved'); }}>
          <label className="text-sm font-medium text-ink-700">Google Maps link or coordinates<input value={place} onChange={(e) => setPlace(e.target.value)} required placeholder="https://maps.app.goo.gl/…  or  23.7298, 90.4126" className={cn(inputCls, 'mt-1')} name="office-place" /></label>
          <label className="text-sm font-medium text-ink-700">Range (metres)<input value={radius} onChange={(e) => setRadius(e.target.value.replace(/\D/g, ''))} inputMode="numeric" className={cn(inputCls, 'mt-1')} name="office-radius" /></label>
          <button className={btn.primary} disabled={!!busy}>{busy === 'save' ? <Loader2 className="size-4 animate-spin" /> : null}Save</button>
          <div className="flex flex-wrap gap-2 sm:col-span-3">
            <button type="button" className={btn.secondary} disabled={!!busy} onClick={async () => { setBusy('gps'); try { const p = await locate(); setPlace(`${p.lat.toFixed(6)}, ${p.lng.toFixed(6)}`); toast(`Location found, exact to about ${p.accuracy} m. Press Save.`); } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(''); } }}>{busy === 'gps' ? <Loader2 className="size-4 animate-spin" /> : <LocateFixed className="size-4" />}I am at the office now: use my location</button>
            {office ? <button type="button" className={cn(btn.secondary, 'text-ember-700')} disabled={!!busy} onClick={() => { if (confirm('Remove the office location? Staff can then clock in from anywhere.')) void send('rm', { remove: true }, 'Office location removed'); }}>Remove</button> : null}
          </div>
        </form>
      ) : null}
    </section>
  );
}

export type LogRow = { key: string; who: string; sub?: string | null; row: NonNullable<Row> | null };
/** In and out times in words, with everything outside the office range in red. */
export function AttendanceLog({ rows, first }: { rows: LogRow[]; first: string }) {
  const R = ({ children }: { children: React.ReactNode }) => <span className="block text-xs font-bold text-ember-600">{children}</span>;
  return (
    <div className="mb-6 overflow-x-auto rounded-xl border border-ink-100 bg-white">
      <table className="w-full min-w-[620px] text-sm" data-testid="attendance-log">
        <thead className="border-b border-ink-100 bg-sand-100/60 text-left text-xs font-semibold text-ink-500"><tr><th className="px-4 py-2.5">{first}</th><th className="px-3 py-2.5">Clock in</th><th className="px-3 py-2.5">Clock out</th><th className="px-4 py-2.5">Attendance</th></tr></thead>
        <tbody>
          {rows.map(({ key, who, sub, row: r }) => {
            const timed = r && !['leave', 'absent'].includes(r.status);
            return (
              <tr key={key} className="border-t border-ink-100 align-top" data-log={key}>
                <td className="px-4 py-2.5 font-semibold text-ink-900">{who}{sub ? <span className="block text-xs font-normal text-ink-500">{sub}</span> : null}</td>
                <td className="px-3 py-2.5 tabular-nums">{timed ? <>{hm(r.check_in) === '00:00' ? '–' : fmt12(r.check_in)}{Number(r.in_range) === 1 ? <span className="block text-xs text-forest-700">Office range</span> : r.in_range !== null && r.in_range !== undefined ? <R>Outside · {far(r.in_distance)}</R> : null}</> : '–'}</td>
                <td className="px-3 py-2.5 tabular-nums">{timed && r.check_out ? <>{fmt12(r.check_out)}{Number(r.auto_out) ? <R>Automatic: outside more than 1 hour</R> : Number(r.out_range) === 1 ? <span className="block text-xs text-forest-700">Office range</span> : r.out_range !== null && r.out_range !== undefined ? <R>Outside · {far(r.out_distance)}</R> : null}</> : timed && r.outside_since ? <R>Out of range since {fmt12(r.outside_since)}</R> : '–'}</td>
                <td className="px-4 py-2.5">{r ? <span className={cn('inline-block rounded-full px-2.5 py-0.5 text-xs font-bold', CELL[r.status]?.c)}>{r.status === 'outside' ? 'Outside, not counted' : r.status.replace('_', ' ').replace(/^./, (c) => c.toUpperCase())}</span> : <span className="text-xs text-ink-500">Not clocked in</span>}{r?.note ? <span className="mt-1 block text-xs text-ink-500">{r.note}</span> : null}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

type Person = { id: number; name: string; job_title: string | null; joined?: string; rows: Record<string, { check_in: string; check_out: string | null; status: string; note: string | null } & Geo>; present: number; late: number; half: number; leave: number; absent: number; outside: number };
const CELL: Record<string, { l: string; c: string }> = {
  present: { l: 'P', c: 'bg-forest-100 text-forest-900' }, late: { l: 'L', c: 'bg-amber-100 text-amber-900' }, half_day: { l: 'H', c: 'bg-sky-100 text-sky-900' },
  leave: { l: 'V', c: 'bg-violet-100 text-violet-900' }, absent: { l: 'A', c: 'bg-ember-100 text-ember-800' }, outside: { l: 'O', c: 'bg-white text-ember-600 ring-2 ring-inset ring-ember-600' },
};

/** Month grid: one row per person, one cell per day. Admins click a cell to correct it. */
export function AttendanceGrid({ days, workDays, people, offDays, canEdit, today }: { days: string[]; workDays: string[]; people: Person[]; offDays: number[]; canEdit: boolean; today: string }) {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [edit, setEdit] = useState<{ p: Person; day: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const cur = edit ? edit.p.rows[edit.day] : null;
  async function save(body: Record<string, unknown>) {
    setBusy(true);
    try { await api('/api/erp/attendance', { body }); toast('Attendance updated'); setEdit(null); router.refresh(); }
    catch (e) { toast((e as Error).message, 'error'); }
    finally { setBusy(false); }
  }
  return (
    <>
      <div className="overflow-x-auto rounded-xl border border-ink-100 bg-white">
        <table className="w-full border-collapse text-xs" data-testid="attendance-grid">
          <thead>
            <tr className="bg-sand-100 text-ink-500">
              <th className="sticky left-0 z-10 min-w-44 bg-sand-100 px-3 py-2 text-left text-sm font-semibold">Staff</th>
              {days.map((d) => { const wd = new Date(`${d}T00:00:00Z`).getUTCDay(); return <th key={d} className={cn('min-w-7 px-0.5 py-2 font-semibold', offDays.includes(wd) && 'text-ember-600', d === today && 'bg-forest-800 text-white')}>{Number(d.slice(8))}<span className="block text-[9px] font-normal">{'SMTWTFS'[wd]}</span></th>; })}
              {['Present', 'Late', 'Outside', 'Leave', 'Absent'].map((h) => <th key={h} className="px-2 py-2 text-right font-semibold">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {people.map((p) => (
              <tr key={p.id} className="border-t border-ink-100" data-user={p.id}>
                <td className="sticky left-0 z-10 bg-white px-3 py-2"><b className="text-sm text-ink-900">{p.name}</b>{p.job_title ? <span className="block text-ink-500">{p.job_title}</span> : null}</td>
                {days.map((d) => {
                  const r = p.rows[d];
                  const wd = new Date(`${d}T00:00:00Z`).getUTCDay();
                  const off = offDays.includes(wd);
                  const miss = !r && workDays.includes(d) && (!p.joined || d >= p.joined);
                  const k = r ? CELL[r.status] : miss ? CELL.absent : null;
                  const tip = r ? `${dmy(d)}: ${r.status}${r.status === 'present' || r.status === 'late' || r.status === 'half_day' || r.status === 'outside' ? ` · in ${hm(r.check_in)}${r.check_out ? `, out ${hm(r.check_out)}${Number(r.auto_out) ? ' (automatic)' : ''}` : ''}` : ''}${r.note ? ` · ${r.note}` : ''}` : miss ? `${dmy(d)}: absent (no check-in)` : dmy(d);
                  return (
                    <td key={d} className={cn('p-0.5 text-center', off && !r && 'bg-sand-100/70')}>
                      <button type="button" title={tip} aria-label={tip} disabled={!canEdit || d > today} onClick={() => setEdit({ p, day: d })} data-day={d} data-status={r?.status || (miss ? 'absent' : '')}
                        className={cn('relative grid h-7 w-full place-items-center rounded font-bold', k ? k.c : 'text-ink-300', canEdit && d <= today && 'hover:ring-2 hover:ring-forest-400')}>
                        {k ? k.l : off ? '·' : ''}
                        {r && (Number(r.auto_out) || Number(r.out_range) === 0) && r.check_out && r.status !== 'outside' ? <i aria-hidden className="absolute right-0.5 top-0.5 size-1.5 rounded-full bg-ember-600" /> : null}
                      </button>
                    </td>
                  );
                })}
                <td className="px-2 text-right text-sm font-bold text-forest-800">{p.present + p.late + p.half}</td>
                <td className="px-2 text-right text-sm text-amber-800">{p.late}</td>
                <td className="px-2 text-right text-sm font-bold text-ember-600" data-testid="outside-count">{p.outside}</td>
                <td className="px-2 text-right text-sm text-violet-800">{p.leave}</td>
                <td className="px-2 text-right text-sm font-bold text-ember-700" data-testid="absent-count">{p.absent}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 flex flex-wrap gap-3 text-xs text-ink-500">
        {Object.entries({ present: 'Present', late: 'Late', half_day: 'Half day', leave: 'Leave', absent: 'Absent', outside: 'Outside office (not counted)' }).map(([k, l]) => <span key={k} className="inline-flex items-center gap-1"><i className={cn('grid size-4 place-items-center rounded text-[10px] font-bold not-italic', CELL[k].c)}>{CELL[k].l}</i>{l}</span>)}
        <span className="inline-flex items-center gap-1"><i className="size-1.5 rounded-full bg-ember-600" />Clocked out outside or automatically</span><span>· = weekly holiday</span>{canEdit ? <span>Click a day to correct it.</span> : null}
      </p>
      {edit ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="Edit attendance">
          <form className="w-full max-w-sm rounded-xl bg-white p-5 shadow-2xl" onSubmit={(e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)); void save({ action: 'set', user_id: edit.p.id, day: edit.day, ...f }); }}>
            <div className="mb-3 flex items-center justify-between"><h3 className="font-semibold">{edit.p.name} · {dmy(edit.day)}</h3><button type="button" className={btn.ghost} onClick={() => setEdit(null)} aria-label="Close"><X className="size-4" /></button></div>
            <label className="block text-sm">Status<select name="status" defaultValue={cur?.status || 'present'} className={cn(inputCls, 'mt-1')}>{Object.keys(CELL).map((k) => <option key={k} value={k}>{k.replace('_', ' ')}</option>)}</select></label>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <label className="text-sm">In<input name="check_in" type="time" defaultValue={hm(cur?.check_in) === '00:00' ? '' : hm(cur?.check_in)} className={cn(inputCls, 'mt-1')} /></label>
              <label className="text-sm">Out<input name="check_out" type="time" defaultValue={hm(cur?.check_out)} className={cn(inputCls, 'mt-1')} /></label>
            </div>
            <label className="mt-3 block text-sm">Note<input name="note" defaultValue={cur?.note || ''} maxLength={255} className={cn(inputCls, 'mt-1')} placeholder="Sick leave, field visit…" /></label>
            <div className="mt-4 flex gap-2">
              <button className={btn.primary} disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : null}Save</button>
              {cur ? <button type="button" className={btn.secondary} disabled={busy} onClick={() => save({ action: 'clear', user_id: edit.p.id, day: edit.day })}>Clear day</button> : null}
            </div>
          </form>
        </div>
      ) : null}
    </>
  );
}
