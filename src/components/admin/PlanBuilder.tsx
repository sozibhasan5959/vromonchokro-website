'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Bookmark, CalendarCheck, Check, ChevronDown, Copy, ExternalLink, Eye, ImageIcon, Link2, Loader2, MessageCircle, Pencil, Plus, Printer, Save, Search, Trash2, X } from 'lucide-react';
import { PdfButton } from '@/components/booking/PdfButton';
import { DateInput } from '@/components/DateInput';
import { PlanPaper, type PlanDoc } from '@/components/plan/PlanDocument';
import { cn } from '@/lib/cn';
import {
  addDays, daysFromStops, EXCLUDE_PRESETS, GROUP_LABEL, guestView, INCLUDE_PRESETS, ITEM_GROUPS, lineAmount, nightsOf, planTotals, questionsIn, TIMES_LABEL, UNIT_LABEL, UNITS,
  type ItemGroup, type L2, type PlanData, type PlanItem,
} from '@/lib/dream';
import type { CatalogItem, PlanBusiness } from '@/lib/server/dream';
import { useAdmin } from './AdminProvider';
import { MediaPicker } from './MediaPicker';
import { btn, inputCls } from './ui';

type Plan = { id: number; plan_no: string; status: string; lang: 'bn' | 'en'; name: string; phone: string; title: string; data: PlanData; valid_until: string | null; booking_id: number | null; request_id: number | null; date: string };
type Props = { plan: Plan; business: Record<'bn' | 'en', PlanBusiness>; url: string; message: string; tours: { id: number; title: string }[]; places: { name: string; image: string }[]; canBook: boolean; canDelete: boolean };

const small = cn(inputCls, 'px-2.5 py-1.5 text-sm');
const lab = 'mb-1 block text-xs font-semibold text-ink-500';
const tk = (n: number) => `৳${Math.round(n).toLocaleString('en-IN')}`;
const uid = () => Math.random().toString(36).slice(2, 9);
/** Number box that can be emptied while typing. */
function Num({ value, onChange, className, ...p }: { value: number | null; onChange: (n: number | null) => void; className?: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [text, setText] = useState(value === null ? '' : String(value));
  const [last, setLast] = useState(value);
  if (value !== last) { setLast(value); if (Number(text || NaN) !== value) setText(value === null ? '' : String(value)); }
  return <input {...p} inputMode="decimal" className={cn(small, 'text-right tabular-nums', className)} value={text} onFocus={(e) => e.target.select()}
    onChange={(e) => { const t = e.target.value.replace(/[০-৯]/g, (x) => String('০১২৩৪৫৬৭৮৯'.indexOf(x))).replace(/[^\d.]/g, ''); setText(t); const n = t === '' ? null : Number(t); if (n === null || Number.isFinite(n)) { setLast(n); onChange(n); } }} />;
}

function Section({ id, title, info, open, toggle, children }: { id: string; title: string; info?: ReactNode; open: boolean; toggle: () => void; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-ink-100 bg-white">
      <h2><button type="button" aria-expanded={open} aria-controls={`sec-${id}`} onClick={toggle} data-testid={`plan-sec-${id}`} className="flex w-full items-center gap-3 px-4 py-3.5 text-left sm:px-5">
        <span className="font-display text-lg font-bold text-forest-950">{title}</span><span className="ml-auto text-sm text-ink-500">{info}</span><ChevronDown aria-hidden className={cn('size-5 shrink-0 text-ink-500 transition-transform', open && 'rotate-180')} />
      </button></h2>
      {open ? <div id={`sec-${id}`} className="border-t border-ink-100 px-4 py-4 sm:px-5">{children}</div> : null}
    </section>
  );
}

const Move = ({ i, n, move, remove, what }: { i: number; n: number; move: (by: number) => void; remove: () => void; what: string }) => (
  <span className="flex shrink-0">
    <button type="button" className={btn.ghost} disabled={!i} aria-label={`Move ${what} up`} onClick={() => move(-1)}><ArrowUp className="size-4" /></button>
    <button type="button" className={btn.ghost} disabled={i === n - 1} aria-label={`Move ${what} down`} onClick={() => move(1)}><ArrowDown className="size-4" /></button>
    <button type="button" className={cn(btn.ghost, 'hover:text-ember-700')} aria-label={`Remove ${what}`} onClick={remove}><Trash2 className="size-4" /></button>
  </span>
);

/** Ticks for the usual lines, and a box for anything else. */
function LineList({ label, value, presets, lang, onChange, testid }: { label: string; value: string[]; presets: L2[]; lang: 'bn' | 'en'; onChange: (v: string[]) => void; testid: string }) {
  const [t, setT] = useState('');
  const add = () => { const x = t.trim(); if (x && !value.includes(x)) onChange([...value, x]); setT(''); };
  const left = presets.map((p) => p[lang]).filter((p) => !value.includes(p));
  return (
    <div data-testid={testid}>
      <p className="mb-2 font-semibold text-forest-950">{label}</p>
      <ul className="space-y-1">{value.map((x, i) => <li key={`${x}-${i}`} className="flex items-center gap-2 rounded-md bg-sand-100 py-1 pl-3 pr-1 text-sm"><Check aria-hidden className="size-4 shrink-0 text-forest-700" /><span className="flex-1">{x}</span><button type="button" aria-label={`Remove ${x}`} className="p-1.5 text-ink-500 hover:text-ember-700" onClick={() => onChange(value.filter((_, j) => j !== i))}><X className="size-4" /></button></li>)}</ul>
      <div className="mt-2 flex gap-2"><input className={small} value={t} placeholder="Type a line and press Enter" aria-label={`Add to: ${label}`} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} /><button type="button" className={btn.secondary} onClick={add} aria-label="Add line"><Plus className="size-4" /></button></div>
      {left.length ? <div className="mt-2 flex flex-wrap gap-1.5">{left.map((p) => <button key={p} type="button" className="rounded-full border border-ink-100 px-2.5 py-1 text-xs font-medium text-ink-700 hover:border-forest-700" onClick={() => onChange([...value, p])}>+ {p}</button>)}</div> : null}
    </div>
  );
}

/** Tour plan / quotation: everything the guest will read is typed or picked on the left and drawn on A4 on the right. */
export function PlanBuilder({ plan, business, url, message, tours, places, canBook, canDelete }: Props) {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [head, setHead] = useState({ title: plan.title, name: plan.name, phone: plan.phone, lang: plan.lang, valid_until: plan.valid_until || '' });
  const [d, setD] = useState<PlanData>(plan.data);
  const [ids, setIds] = useState<string[]>(() => plan.data.items.map(uid));
  const [saved, setSaved] = useState(() => JSON.stringify([{ title: plan.title, name: plan.name, phone: plan.phone, lang: plan.lang, valid_until: plan.valid_until || '' }, plan.data]));
  const [busy, setBusy] = useState('');
  const [open, setOpen] = useState<Record<string, boolean>>({ guest: true, cost: true });
  const [tab, setTab] = useState<'edit' | 'view'>('edit');
  const [pick, setPick] = useState(false);
  const [paste, setPaste] = useState('');
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [find, setFind] = useState('');
  const dirty = JSON.stringify([head, d]) !== saved;
  const lang = head.lang;
  const set = (p: Partial<PlanData>) => setD((x) => ({ ...x, ...p }));
  const t = planTotals(d);

  useEffect(() => { void api<{ items: CatalogItem[] }>(`/api/erp/plans/catalog?lang=${lang}`).then((r) => setCatalog(r.items)).catch(() => { /* the search box says there is nothing */ }); }, [api, lang]);
  useEffect(() => {
    if (!dirty) return;
    const stop = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    addEventListener('beforeunload', stop);
    return () => removeEventListener('beforeunload', stop);
  }, [dirty]);

  const doc = useMemo<PlanDoc>(() => ({ planNo: plan.plan_no, date: plan.date, validUntil: head.valid_until || null, title: head.title || '…', name: head.name, lang, view: guestView(d), business: business[lang] }), [plan.plan_no, plan.date, head, lang, d, business]);
  const slow = useDeferredValue(doc);

  // The preview is drawn as wide as its column allows.
  const frame = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.7);
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const o = new ResizeObserver(([e]) => { if (e.contentRect.width > 80) setScale(Math.min(1, e.contentRect.width / 794)); });
    o.observe(el);
    return () => o.disconnect();
  }, []);

  async function save(quiet = false): Promise<boolean> {
    if (!dirty) return true;
    setBusy('save');
    try {
      const now = JSON.stringify([head, d]);
      await api(`/api/erp/plans/${plan.id}`, { method: 'PUT', body: { ...head, data: d } });
      setSaved(now); if (!quiet) toast('Saved'); router.refresh();
      return true;
    } catch (e) { toast((e as Error).message, 'error'); return false; } finally { setBusy(''); }
  }
  async function act(key: string, fn: () => Promise<void>) { setBusy(key); try { await fn(); } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(''); } }
  const markSent = async () => { if (!(await save(true))) return false; try { await api(`/api/erp/plans/${plan.id}`, { method: 'PATCH', body: { action: 'sent' } }); router.refresh(); return true; } catch (e) { toast((e as Error).message, 'error'); return false; } };
  async function whatsapp() {
    const digits = head.phone.replace(/\D/g, '');
    const wa = digits.startsWith('880') ? digits : digits.startsWith('0') ? `88${digits}` : digits;
    // Opened at once: a window opened after waiting for the server is blocked by the browser.
    const w = window.open('', '_blank');
    if (!(await markSent())) { w?.close(); return; }
    const text = message.replace('{name}', head.name).replace('{title}', head.title);
    const to = `https://wa.me/${wa}?text=${encodeURIComponent(text)}`;
    if (w) { w.opener = null; w.location.href = to; } else window.location.href = to;
  }
  async function copyLink() { if (!(await markSent())) return; await navigator.clipboard?.writeText(url).then(() => toast('Link copied. The guest can open the plan now.'), () => toast(url)); }

  const upItem = (i: number, p: Partial<PlanItem>) => set({ items: d.items.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  const swap = <T,>(list: T[], i: number, by: number) => { const y = [...list]; const [m] = y.splice(i, 1); y.splice(i + by, 0, m); return y; };
  function addItem(p: Partial<PlanItem> & { g: ItemGroup }) {
    const nights = nightsOf(d.stops) || 1;
    const unit = p.unit || (p.g === 'stay' ? 'room' : p.g === 'transport' || p.g === 'food' || p.g === 'activity' ? 'person' : 'item');
    const it: PlanItem = { title: '', note: '', rate: 0, cost: null, times: p.g === 'stay' ? nights : 1, qty: unit === 'person' ? t.people : unit === 'room' ? Math.max(1, Math.ceil(d.adults / 2)) : 1, ...p, unit };
    setD((x) => ({ ...x, items: [...x.items, it] })); setIds((x) => [...x, uid()]);
  }
  const found = find.trim() ? catalog.filter((c) => find.toLowerCase().split(/\s+/).every((w) => `${c.title} ${c.note}`.toLowerCase().includes(w))).slice(0, 30) : [];
  async function keepPrice(i: PlanItem) { try { await api('/api/erp/plans/prices', { body: i }); toast('Price kept. You can pick it in every plan.'); setCatalog((await api<{ items: CatalogItem[] }>(`/api/erp/plans/catalog?lang=${lang}`)).items); } catch (e) { toast((e as Error).message, 'error'); } }
  async function fromTour(id: string) {
    if (!id || ((d.days.some((x) => x.text) || d.items.some((x) => x.rate)) && !confirm('Take the day plan, photo and included list from this package? What you wrote there is replaced.'))) return;
    await act('tour', async () => {
      const r = await api(`/api/erp/plans/catalog?lang=${lang}&tour=${id}`);
      set({ cover: r.cover || d.cover, days: r.days.length ? r.days : d.days, includes: r.includes.length ? r.includes : d.includes, excludes: r.excludes.length ? r.excludes : d.excludes, items: [{ g: 'other', title: r.title, note: r.duration, unit: 'person', qty: t.people, times: 1, rate: r.price, cost: null }] });
      setIds([uid()]); setHead((h) => ({ ...h, title: r.title }));
      toast('Package filled in. Change anything you like.');
    });
  }
  function setStart(start: string) { set({ start, end: start ? (nightsOf(d.stops) ? addDays(start, nightsOf(d.stops)) : d.end && d.end >= start ? d.end : start) : '' }); }
  const sec = (id: string) => ({ id, open: !!open[id], toggle: () => setOpen((o) => ({ ...o, [id]: !o[id] })) });

  return (
    <div className="min-w-0">
      <style>{'@media screen { .print-only { display: none !important; } } @page { size: A4; margin: 0; } @media print { html, body { background: #fff !important; } body * { visibility: hidden; } .print-area, .print-area * { visibility: visible; } .print-area { position: absolute; inset: 0 auto auto 0; } .inv-sheet { break-after: page; box-shadow: none !important; } * { print-color-adjust: exact; -webkit-print-color-adjust: exact; } } .inv-sheet { display: flex; flex-direction: column; background: #fff; color: #161a2e; box-sizing: border-box; overflow: hidden; font-family: "Hind Siliguri", system-ui, sans-serif; }'}</style>

      <div className="-mx-4 mb-5 flex flex-wrap items-center gap-2 border-b border-ink-100 bg-sand-50/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 xl:sticky xl:top-0 xl:z-20">
        <button type="button" data-testid="plan-save" className={btn.primary} disabled={!dirty || busy === 'save'} onClick={() => void save()}>{busy === 'save' ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}{dirty ? 'Save' : 'Saved'}</button>
        <button type="button" data-testid="plan-whatsapp" className="inline-flex items-center gap-2 rounded-md bg-[#1a8f49] px-4 py-2 text-sm font-semibold text-white hover:bg-[#157a3e] disabled:opacity-60" disabled={!!busy || !head.phone} title={head.phone ? undefined : "Write the guest's number first"} onClick={() => void whatsapp()}><MessageCircle className="size-4" />Send on WhatsApp</button>
        <PdfButton label="PDF" busyLabel="Making PDF" fileName={`${plan.plan_no}.pdf`} className={btn.secondary} />
        <button type="button" className={btn.secondary} onClick={() => window.print()}><Printer className="size-4" />Print</button>
        <button type="button" data-testid="plan-link" className={btn.secondary} disabled={!!busy} onClick={() => void copyLink()}><Link2 className="size-4" />Copy link</button>
        {plan.booking_id ? <Link className={btn.secondary} href={`/erp/bookings/${plan.booking_id}`}><CalendarCheck className="size-4" />Open booking</Link>
          : canBook ? <button type="button" data-testid="plan-book" className={btn.secondary} disabled={!!busy} onClick={() => { if (confirm('Make a booking from this plan? The guest then pays and gets the invoice as for every booking.')) void act('book', async () => { if (!(await save(true))) return; const r = await api(`/api/erp/plans/${plan.id}/booking`, { body: {} }); toast('Booking made'); router.push(`/erp/bookings/${r.id}`); }); }}><CalendarCheck className="size-4" />Make booking</button> : null}
        <div className="ml-auto flex gap-1">
          {plan.status !== 'draft' ? <a className={btn.ghost} href={url} target="_blank" rel="noopener noreferrer" aria-label="Open the guest's page" title="Open the guest's page"><ExternalLink className="size-4" /></a> : null}
          <button type="button" className={btn.ghost} aria-label="Copy this plan" title="Copy this plan for another guest" data-testid="plan-copy" onClick={() => void act('copy', async () => { if (!(await save(true))) return; const r = await api('/api/erp/plans', { body: { copy_of: plan.id } }); toast('Copied. This is the new plan.'); router.push(`/erp/plans/${r.id}`); })}><Copy className="size-4" /></button>
          {plan.status === 'draft' || canDelete ? <button type="button" className={cn(btn.ghost, 'hover:text-ember-700')} aria-label="Delete this plan" title="Delete this plan" onClick={() => { if (confirm('Delete this plan? The link stops working.')) void act('del', async () => { await api(`/api/erp/plans/${plan.id}`, { method: 'DELETE' }); setSaved(JSON.stringify([head, d])); router.push('/erp/plans'); }); }}><Trash2 className="size-4" /></button>
            : plan.status !== 'booked' && plan.status !== 'closed' ? <button type="button" className={btn.ghost} aria-label="Close this plan" title="Close this plan" onClick={() => void act('close', async () => { await api(`/api/erp/plans/${plan.id}`, { method: 'PATCH', body: { action: 'close' } }); toast('Closed'); router.refresh(); })}><X className="size-4" /></button> : null}
        </div>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-1 rounded-lg bg-sand-200 p-1 xl:hidden">
        {(['edit', 'view'] as const).map((k) => <button key={k} type="button" aria-pressed={tab === k} data-testid={`plan-tab-${k}`} onClick={() => setTab(k)} className={cn('flex items-center justify-center gap-2 rounded-md py-2 text-sm font-semibold', tab === k ? 'bg-white text-forest-950 shadow-sm' : 'text-ink-700')}>{k === 'edit' ? <><Pencil className="size-4" />Write</> : <><Eye className="size-4" />See the plan</>}</button>)}
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.92fr)]">
        <div className={cn('min-w-0 space-y-3', tab !== 'edit' && 'hidden xl:block')}>
          <Section {...sec('guest')} title="Guest and trip" info={`${t.people} people`}>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2"><label className={lab} htmlFor="p-tour">Start from one of our packages</label><select id="p-tour" className={small} value="" onChange={(e) => void fromTour(e.target.value)}><option value="">Empty plan</option>{tours.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</select></div>
              <div className="sm:col-span-2"><label className={lab} htmlFor="p-title">Title of the plan</label><input id="p-title" className={cn(inputCls, 'font-semibold')} value={head.title} maxLength={200} onChange={(e) => setHead({ ...head, title: e.target.value })} /></div>
              <div><label className={lab} htmlFor="p-name">Guest name</label><input id="p-name" className={small} value={head.name} maxLength={120} onChange={(e) => setHead({ ...head, name: e.target.value })} /></div>
              <div><label className={lab} htmlFor="p-phone">Mobile / WhatsApp</label><input id="p-phone" className={small} value={head.phone} maxLength={30} inputMode="tel" onChange={(e) => setHead({ ...head, phone: e.target.value })} /></div>
              <div className="grid grid-cols-2 gap-3"><div><label className={lab} htmlFor="p-adults">Adults</label><Num id="p-adults" value={d.adults} onChange={(n) => set({ adults: Math.max(1, Math.round(n || 1)) })} /></div><div><label className={lab} htmlFor="p-children">Children</label><Num id="p-children" value={d.children} onChange={(n) => set({ children: Math.round(n || 0) })} /></div></div>
              <div><span className={lab}>Language of the plan</span><div className="grid grid-cols-2 gap-1 rounded-md bg-sand-100 p-1">{(['bn', 'en'] as const).map((l) => <button key={l} type="button" aria-pressed={lang === l} className={cn('rounded py-1 text-sm font-semibold', lang === l ? 'bg-white shadow-sm' : 'text-ink-500')} onClick={() => setHead({ ...head, lang: l })}>{l === 'bn' ? 'বাংলা' : 'English'}</button>)}</div></div>
              <div><label className={lab} htmlFor="p-start">Start date</label><DateInput id="p-start" className={small} value={d.start} onChange={setStart} /></div>
              <div><label className={lab} htmlFor="p-end">Return date</label><DateInput id="p-end" className={small} value={d.end} min={d.start || undefined} onChange={(v) => set({ end: v })} /></div>
              <div><label className={lab} htmlFor="p-valid">Price holds until</label><DateInput id="p-valid" className={small} value={head.valid_until} onChange={(v) => setHead({ ...head, valid_until: v })} /></div>
              <div><label className={lab} htmlFor="p-from">Starts from</label><input id="p-from" className={small} value={d.boarding} maxLength={160} placeholder="Dhaka, Sayedabad" onChange={(e) => set({ boarding: e.target.value, ret: d.ret === d.boarding || !d.ret ? e.target.value : d.ret })} /></div>
              <div className="sm:col-span-2">
                <span className={lab}>Places and nights</span>
                <ul className="space-y-1.5">{d.stops.map((s, i) => (
                  <li key={i} className="flex items-center gap-2"><input className={small} value={s.place} aria-label={`Place ${i + 1}`} maxLength={120} onChange={(e) => set({ stops: d.stops.map((x, j) => (j === i ? { ...x, place: e.target.value } : x)) })} /><Num className="w-16 shrink-0" value={s.nights} aria-label={`Nights in ${s.place}`} onChange={(n) => { const stops = d.stops.map((x, j) => (j === i ? { ...x, nights: Math.round(n || 0) } : x)); set({ stops, end: d.start ? addDays(d.start, nightsOf(stops)) : d.end }); }} /><span className="text-sm text-ink-500">nights</span><Move i={i} n={d.stops.length} what={s.place || 'place'} move={(by) => set({ stops: swap(d.stops, i, by) })} remove={() => set({ stops: d.stops.filter((_, j) => j !== i) })} /></li>
                ))}</ul>
                <button type="button" className={cn(btn.secondary, 'mt-2')} onClick={() => set({ stops: [...d.stops, { place: '', nights: 1 }] })}><Plus className="size-4" />Add place</button>
              </div>
              <div><label className={lab} htmlFor="p-ret">Returns to</label><input id="p-ret" className={small} value={d.ret} maxLength={160} onChange={(e) => set({ ret: e.target.value })} /></div>
              <div className="sm:col-span-2"><label className={lab} htmlFor="p-intro">Short text under the title</label><textarea id="p-intro" rows={2} maxLength={1200} className={small} value={d.intro} onChange={(e) => set({ intro: e.target.value })} /></div>
              <div className="sm:col-span-2">
                <span className={lab}>Photo at the top</span>
                <div className="flex flex-wrap items-center gap-2">
                  {places.slice(0, 10).map((p) => <button key={p.image} type="button" title={p.name} aria-label={`Photo of ${p.name}`} aria-pressed={d.cover === p.image} onClick={() => set({ cover: p.image })} className={cn('h-12 w-16 rounded-md bg-cover bg-center', d.cover === p.image && 'ring-2 ring-ember-600 ring-offset-2')} style={{ backgroundImage: `url("${p.image}")` }} />)}
                  <button type="button" className={btn.secondary} onClick={() => setPick(true)}><ImageIcon className="size-4" />Another photo</button>
                  {d.cover ? <button type="button" className={btn.ghost} onClick={() => set({ cover: '' })}>No photo</button> : null}
                </div>
              </div>
            </div>
          </Section>

          <Section {...sec('cost')} title="Prices" info={<strong className="tabular-nums text-forest-950">{tk(t.total)}</strong>}>
            <div className="relative">
              <Search aria-hidden className="pointer-events-none absolute left-3 top-2.5 size-4 text-ink-500" />
              <input className={cn(inputCls, 'pl-9')} data-testid="price-search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search a resort, room, bus, food or saved price" aria-label="Search prices" />
              {find.trim() ? (
                <ul className="mt-1 max-h-72 divide-y divide-ink-100 overflow-y-auto rounded-lg border border-ink-100" data-testid="price-results">
                  {found.map((c) => (
                    <li key={c.key} className="flex items-center"><button type="button" className="flex flex-1 items-baseline gap-3 px-3 py-2 text-left text-sm hover:bg-sand-100" onClick={() => { addItem({ g: c.g, title: c.title, note: c.note, unit: c.unit, rate: c.rate, cost: c.cost }); setFind(''); }}><span className="flex-1">{c.title}{c.from === 'saved' ? <span className="ml-2 text-xs text-ink-500">saved price</span> : null}</span><span className="font-semibold tabular-nums">{tk(c.rate)}</span><span className="w-16 text-xs text-ink-500">per {UNIT_LABEL[c.unit].en}</span></button>
                      {c.from === 'saved' ? <button type="button" className={btn.ghost} aria-label={`Forget the saved price ${c.title}`} onClick={() => void api('/api/erp/plans/prices', { method: 'DELETE', body: { id: Number(c.key.slice(1)) } }).then(() => setCatalog((x) => x.filter((y) => y.key !== c.key)), (e) => toast(e.message, 'error'))}><X className="size-4" /></button> : null}</li>
                  ))}
                  {found.length ? null : <li className="px-3 py-3 text-sm text-ink-500">Nothing with that name. <button type="button" className="font-semibold text-forest-800 underline" onClick={() => { addItem({ g: 'other', title: find.trim() }); setFind(''); }}>Add “{find.trim()}” as a new line</button></li>}
                </ul>
              ) : null}
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">{ITEM_GROUPS.map((g) => <button key={g} type="button" data-testid={`add-${g}`} className="rounded-full border border-ink-100 px-3 py-1.5 text-sm font-semibold text-ink-700 hover:border-forest-700" onClick={() => addItem({ g })}>+ {GROUP_LABEL[g].en}</button>)}</div>
            <ul className="mt-4 space-y-3">
              {d.items.map((i, k) => (
                <li key={ids[k] || k} className="rounded-lg border border-ink-100 p-3" data-testid="plan-item">
                  <div className="flex items-start gap-2">
                    <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[130px_minmax(0,1fr)]">
                      <select className={small} aria-label="Part of the trip" value={i.g} onChange={(e) => upItem(k, { g: e.target.value as ItemGroup })}>{ITEM_GROUPS.map((g) => <option key={g} value={g}>{GROUP_LABEL[g].en}</option>)}</select>
                      <input className={cn(small, 'font-semibold')} aria-label="Name" placeholder="Name of the resort, bus, food…" value={i.title} maxLength={200} onChange={(e) => upItem(k, { title: e.target.value })} />
                      <input className={cn(small, 'sm:col-span-2')} aria-label="Details" placeholder="Details the guest reads (room type, bus name, menu)" value={i.note} maxLength={255} onChange={(e) => upItem(k, { note: e.target.value })} />
                    </div>
                    <Move i={k} n={d.items.length} what={i.title || 'line'} move={(by) => { set({ items: swap(d.items, k, by) }); setIds(swap(ids, k, by)); }} remove={() => { set({ items: d.items.filter((_, j) => j !== k) }); setIds(ids.filter((_, j) => j !== k)); }} />
                  </div>
                  <div className="mt-2 grid grid-cols-2 items-end gap-2 sm:grid-cols-[104px_72px_1fr_1fr_1fr]">
                    <div><span className={lab}>Counted per</span><select className={small} aria-label="Counted per" value={i.unit} onChange={(e) => upItem(k, { unit: e.target.value as PlanItem['unit'] })}>{UNITS.map((u) => <option key={u} value={u}>{UNIT_LABEL[u].en}</option>)}</select></div>
                    <div><span className={lab}>How many</span><Num aria-label="How many" value={i.qty} onChange={(n) => upItem(k, { qty: n ?? 0 })} /></div>
                    <div><span className={lab}>× {TIMES_LABEL[i.g].en}s</span><Num aria-label={`${TIMES_LABEL[i.g].en}s`} value={i.times} onChange={(n) => upItem(k, { times: n ?? 0 })} /></div>
                    <div><span className={lab}>Price ৳</span><Num aria-label="Price" data-testid="item-rate" value={i.rate} onChange={(n) => upItem(k, { rate: n ?? 0 })} /></div>
                    <div className="col-span-2 sm:col-span-1"><span className={lab}>Our cost (hidden)</span><Num aria-label="Our cost, the guest never sees it" className="border-dashed bg-sand-50" value={i.cost} onChange={(n) => upItem(k, { cost: n })} /></div>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-sm"><button type="button" className="inline-flex items-center gap-1.5 text-ink-500 hover:text-forest-800" disabled={!i.title} onClick={() => void keepPrice(i)}><Bookmark className="size-4" />Keep this price for next time</button><strong className="tabular-nums text-forest-950">{tk(lineAmount(i))}</strong></div>
                </li>
              ))}
            </ul>
            {d.items.length ? null : <p className="mt-4 rounded-lg bg-sand-100 px-4 py-5 text-center text-sm text-ink-500">Search a price above, or press one of the parts to write your own line.</p>}
            <div className="mt-4 grid gap-3 border-t border-ink-100 pt-4 sm:grid-cols-3">
              <div><label className={lab} htmlFor="p-disc">Discount ৳</label><Num id="p-disc" value={d.discount || null} onChange={(n) => set({ discount: n ?? 0 })} /></div>
              <div><label className={lab} htmlFor="p-discn">Reason for the discount</label><input id="p-discn" className={small} value={d.discount_note} maxLength={120} onChange={(e) => set({ discount_note: e.target.value })} /></div>
              <div><label className={lab} htmlFor="p-adv">Advance to book, %</label><Num id="p-adv" value={d.advance} onChange={(n) => set({ advance: Math.min(100, Math.round(n ?? 0)) })} /></div>
            </div>
            <fieldset className="mt-3"><legend className={lab}>What the guest sees</legend><div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">{([['items', 'Every price'], ['groups', 'One sum per part'], ['total', 'Only the total']] as const).map(([v, l]) => <label key={v} className="flex min-h-9 items-center gap-2"><input type="radio" name="p-show" checked={d.show === v} onChange={() => set({ show: v })} className="size-4 accent-forest-800" />{l}</label>)}</div></fieldset>
            <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 rounded-lg bg-forest-50 px-4 py-3 text-sm sm:grid-cols-4" data-testid="plan-sums">
              <div><dt className="text-ink-500">Total</dt><dd className="font-display text-lg font-bold tabular-nums" data-testid="plan-total">{tk(t.total)}</dd></div>
              <div><dt className="text-ink-500">Per person</dt><dd className="font-display text-lg font-bold tabular-nums">{tk(t.perPerson)}</dd></div>
              <div><dt className="text-ink-500">Our cost</dt><dd className="font-semibold tabular-nums">{t.cost ? tk(t.cost) : 'Not written'}</dd></div>
              <div><dt className="text-ink-500">Profit</dt><dd className={cn('font-semibold tabular-nums', t.costKnown && t.profit < 0 && 'text-ember-700')}>{t.costKnown ? tk(t.profit) : 'Fill every cost'}</dd></div>
            </dl>
          </Section>

          <Section {...sec('days')} title="Day by day" info={d.days.length ? `${d.days.length} days` : 'Empty'}>
            {d.stops.length ? <button type="button" className={cn(btn.secondary, 'mb-3')} onClick={() => { if (!d.days.some((x) => x.text) || confirm('Replace the days you wrote?')) set({ days: daysFromStops(d.stops.filter((s) => s.place), lang) }); }}>Make days from the places</button> : null}
            <ol className="space-y-3">
              {d.days.map((x, i) => {
                const up = (p: Partial<typeof x>) => set({ days: d.days.map((y, j) => (j === i ? { ...y, ...p } : y)) });
                return (
                  <li key={i} className="rounded-lg border border-ink-100 p-3" data-testid="plan-day">
                    <div className="flex items-center gap-2"><span className="shrink-0 font-display font-bold text-forest-950">Day {i + 1}</span><input className={cn(small, 'font-semibold')} aria-label={`Title of day ${i + 1}`} value={x.title} maxLength={160} onChange={(e) => up({ title: e.target.value })} /><Move i={i} n={d.days.length} what={`day ${i + 1}`} move={(by) => set({ days: swap(d.days, i, by) })} remove={() => set({ days: d.days.filter((_, j) => j !== i) })} /></div>
                    <textarea rows={3} className={cn(small, 'mt-2')} aria-label={`Plan of day ${i + 1}`} placeholder="What happens on this day" value={x.text} maxLength={1500} onChange={(e) => up({ text: e.target.value })} />
                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">{([['b', 'Breakfast'], ['l', 'Lunch'], ['d', 'Dinner'], ['stay', 'Night stay']] as const).map(([k, l]) => <input key={k} className={small} placeholder={l} aria-label={`${l}, day ${i + 1}`} value={x[k]} maxLength={120} onChange={(e) => up({ [k]: e.target.value })} />)}</div>
                  </li>
                );
              })}
            </ol>
            <button type="button" className={cn(btn.secondary, 'mt-3')} onClick={() => set({ days: [...d.days, { title: '', place: '', text: '', stay: '', b: '', l: '', d: '' }] })}><Plus className="size-4" />Add a day</button>
          </Section>

          <Section {...sec('lists')} title="Included and not included" info={`${d.includes.length} / ${d.excludes.length}`}>
            <div className="grid gap-6 sm:grid-cols-2"><LineList testid="plan-includes" label="Included" value={d.includes} presets={INCLUDE_PRESETS} lang={lang} onChange={(v) => set({ includes: v })} /><LineList testid="plan-excludes" label="Not included" value={d.excludes} presets={EXCLUDE_PRESETS} lang={lang} onChange={(v) => set({ excludes: v })} /></div>
          </Section>

          <Section {...sec('answers')} title="Answers to the guest's questions" info={d.answers.length ? `${d.answers.filter((a) => a.a).length} of ${d.answers.length} answered` : 'Empty'}>
            <label className={lab} htmlFor="p-paste">Paste the WhatsApp message. The questions are picked out for you.</label>
            <div className="flex items-start gap-2"><textarea id="p-paste" rows={3} className={small} value={paste} onChange={(e) => setPaste(e.target.value)} /><button type="button" data-testid="plan-questions" className={btn.secondary} disabled={!paste.trim()} onClick={() => { const q = questionsIn(paste).filter((x) => !d.answers.some((a) => a.q === x)); if (!q.length) { toast('No question found there. Add it by hand.', 'error'); return; } set({ answers: [...d.answers, ...q.map((x) => ({ q: x, a: '' }))] }); setPaste(''); }}>Find questions</button></div>
            <ul className="mt-3 space-y-3">{d.answers.map((a, i) => <li key={i} className="flex items-start gap-1 rounded-lg border border-ink-100 p-3" data-testid="plan-answer"><div className="min-w-0 flex-1 space-y-2"><input className={cn(small, 'font-semibold')} aria-label={`Question ${i + 1}`} value={a.q} maxLength={500} onChange={(e) => set({ answers: d.answers.map((y, j) => (j === i ? { ...y, q: e.target.value } : y)) })} /><textarea rows={2} className={small} aria-label={`Answer ${i + 1}`} placeholder="Your answer. Without an answer the question is not printed." value={a.a} maxLength={1500} onChange={(e) => set({ answers: d.answers.map((y, j) => (j === i ? { ...y, a: e.target.value } : y)) })} /></div><Move i={i} n={d.answers.length} what={`question ${i + 1}`} move={(by) => set({ answers: swap(d.answers, i, by) })} remove={() => set({ answers: d.answers.filter((_, j) => j !== i) })} /></li>)}</ul>
            <button type="button" className={cn(btn.secondary, 'mt-3')} onClick={() => set({ answers: [...d.answers, { q: '', a: '' }] })}><Plus className="size-4" />Add a question</button>
          </Section>

          <Section {...sec('options')} title="Other options for the guest" info={d.options.length || 'None'}>
            <p className="mb-3 text-sm text-ink-500">The same trip with another resort, room or bus, each with its own price.</p>
            <ul className="space-y-2">{d.options.map((o, i) => { const up = (p: Partial<typeof o>) => set({ options: d.options.map((y, j) => (j === i ? { ...y, ...p } : y)) }); return (
              <li key={i} className="flex items-start gap-1 rounded-lg border border-ink-100 p-3"><div className="grid min-w-0 flex-1 grid-cols-2 gap-2"><input className={cn(small, 'col-span-2 font-semibold')} placeholder="e.g. With a sea view room" aria-label={`Option ${i + 1}`} value={o.title} maxLength={160} onChange={(e) => up({ title: e.target.value })} /><input className={cn(small, 'col-span-2')} placeholder="Details" aria-label={`Details of option ${i + 1}`} value={o.note} maxLength={255} onChange={(e) => up({ note: e.target.value })} /><Num aria-label={`Price of option ${i + 1}`} value={o.price} onChange={(n) => up({ price: n ?? 0 })} /><select className={small} aria-label="Price is" value={o.per} onChange={(e) => up({ per: e.target.value as 'person' | 'total' })}><option value="person">per person</option><option value="total">in total</option></select></div><Move i={i} n={d.options.length} what={`option ${i + 1}`} move={(by) => set({ options: swap(d.options, i, by) })} remove={() => set({ options: d.options.filter((_, j) => j !== i) })} /></li>); })}</ul>
            <button type="button" className={cn(btn.secondary, 'mt-3')} onClick={() => set({ options: [...d.options, { title: '', note: '', price: 0, per: 'person' }] })}><Plus className="size-4" />Add an option</button>
          </Section>

          <Section {...sec('terms')} title="Note, terms and payment" info={d.methods ? 'With payment numbers' : 'No payment numbers'}>
            <label className="mb-3 flex min-h-9 items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-forest-800" checked={d.methods} onChange={(e) => set({ methods: e.target.checked })} />Print our payment numbers (bKash, bank) from Payment methods</label>
            <label className={lab} htmlFor="p-note">Note (stands out in the plan)</label><textarea id="p-note" rows={2} className={small} maxLength={800} value={d.note} onChange={(e) => set({ note: e.target.value })} />
            <label className={cn(lab, 'mt-3')} htmlFor="p-terms">Terms, one per line</label><textarea id="p-terms" rows={6} className={small} value={d.terms.join('\n')} onChange={(e) => set({ terms: e.target.value.split('\n').slice(0, 30) })} />
            <p className="mt-1.5 text-xs text-ink-500">What a new plan starts with is written in Settings, Tour plans.</p>
          </Section>
        </div>

        <div className={cn('min-w-0 xl:sticky xl:top-20', tab !== 'view' && 'hidden xl:block')}>
          <div ref={frame} className="xl:max-h-[calc(100dvh-6.5rem)] xl:overflow-y-auto xl:rounded-xl"><PlanPaper doc={slow} scale={scale} /></div>
        </div>
      </div>
      {dirty ? <button type="button" className={cn(btn.primary, 'fixed bottom-4 left-4 z-30 px-6 py-3 text-base shadow-lg xl:hidden')} disabled={busy === 'save'} onClick={() => void save()}><Save className="size-5" />Save</button> : null}
      <MediaPicker open={pick} kind="image" onClose={() => setPick(false)} onPick={(p) => { if (p[0]) set({ cover: p[0] }); setPick(false); }} />
    </div>
  );
}

/** "Make tour plan": from a guest's request, or an empty one. */
export function NewPlanButton({ requestId, label, className }: { requestId?: number; label: string; className?: string }) {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return <button type="button" data-testid="new-plan" disabled={busy} className={className || btn.primary} onClick={async () => { setBusy(true); try { const r = await api('/api/erp/plans', { body: requestId ? { request_id: requestId } : {} }); router.push(`/erp/plans/${r.id}`); } catch (e) { toast((e as Error).message, 'error'); setBusy(false); } }}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}{label}</button>;
}
