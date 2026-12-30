'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { DateInput } from '@/components/DateInput';
import { cn } from '@/lib/cn';
import { AIR, GROUPS, MEALS, REGIONS, REQUEST_STATUS, SOURCES, STAY, TRANSPORT, WISHES, type L2, type Stop } from '@/lib/dream';
import { useAdmin, ApiError } from './AdminProvider';
import { btn, inputCls } from './ui';

export function RequestStatus({ id, status }: { id: number; status: string }) {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <select aria-label="Status" data-testid="request-status" value={status} disabled={busy} className={cn(inputCls, 'w-auto font-semibold')}
      onChange={async (e) => { setBusy(true); try { await api(`/api/erp/custom-tours/${id}`, { method: 'PATCH', body: { status: e.target.value } }); toast('Status saved'); router.refresh(); } catch (x) { toast((x as Error).message, 'error'); } finally { setBusy(false); } }}>
      {Object.entries(REQUEST_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
    </select>
  );
}

export function RequestNote({ id }: { id: number }) {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form className="flex items-start gap-2" onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { await api(`/api/erp/custom-tours/${id}/notes`, { body: { note: text } }); setText(''); router.refresh(); } catch (x) { toast((x as Error).message, 'error'); } finally { setBusy(false); } }}>
      <textarea aria-label="Note" rows={2} maxLength={3000} className={inputCls} placeholder="What did you talk about?" value={text} onChange={(e) => setText(e.target.value)} />
      <button className={btn.secondary} disabled={busy || !text.trim()}>Add</button>
    </form>
  );
}

export function DeleteRequest({ id }: { id: number }) {
  const { api, toast } = useAdmin();
  const router = useRouter();
  return <button type="button" className={btn.danger} onClick={async () => { if (!confirm('Delete this request? Its tour plans stay.')) return; try { await api(`/api/erp/custom-tours/${id}`, { method: 'DELETE' }); toast('Deleted'); router.push('/erp/custom-tours'); router.refresh(); } catch (e) { toast((e as Error).message, 'error'); } }}><Trash2 className="size-4" />Delete</button>;
}

type Row = Record<string, any> & { stops: Stop[]; transport: string[]; wishes: string[] };

/** The same trip form for staff: for guests who write on WhatsApp or call. Only the name is needed to start. */
export function RequestForm({ request }: { request?: Row }) {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [f, setF] = useState<Row>(() => ({
    source: 'whatsapp', locale: 'bn', name: '', phone: '', email: '', region: 'domestic', air_ticket: '', couples: '', group_type: '', adults: 2, children: 0, boarding: '', start_date: '', flexible: false, stay_class: '', rooms: '', stay_wish: '', meals: '', budget: '', budget_per: 'person', message: '',
    ...Object.fromEntries(Object.entries(request || {}).map(([k, v]) => [k, v ?? ''])), stops: request?.stops?.length ? request.stops : [{ place: '', nights: 2 }], transport: request?.transport || [], wishes: request?.wishes || [],
  }));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<Record<string, string>>({});
  const set = (k: string, v: unknown) => setF((x) => ({ ...x, [k]: v }));
  const flip = (k: 'transport' | 'wishes', v: string) => set(k, f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v]);
  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr({});
    try {
      const body = { ...f, stops: f.stops.filter((s) => s.place.trim()) };
      const r = await api(request ? `/api/erp/custom-tours/${request.id}` : '/api/erp/custom-tours', { method: request ? 'PUT' : 'POST', body });
      toast('Saved'); router.push(`/erp/custom-tours/${r.id}`); router.refresh();
    } catch (x) { if (x instanceof ApiError && x.details) setErr(x.details); toast((x as Error).message, 'error'); setBusy(false); }
  }
  const lab = 'mb-1 block text-sm font-semibold text-ink-700';
  const text = (k: string, label: string, p: React.InputHTMLAttributes<HTMLInputElement> = {}) => <div><label className={lab} htmlFor={`r-${k}`}>{label}</label><input id={`r-${k}`} className={inputCls} value={f[k]} aria-invalid={!!err[k]} onChange={(e) => set(k, e.target.value)} {...p} />{err[k] ? <p className="mt-1 text-xs text-ember-700">Check this box</p> : null}</div>;
  const select = (k: string, label: string, map: Record<string, L2 | string>, empty?: string) => <div><label className={lab} htmlFor={`r-${k}`}>{label}</label><select id={`r-${k}`} className={inputCls} value={f[k]} onChange={(e) => set(k, e.target.value)}>{empty !== undefined ? <option value="">{empty}</option> : null}{Object.entries(map).map(([v, l]) => <option key={v} value={v}>{typeof l === 'string' ? l : l.en}</option>)}</select></div>;
  const ticks = (k: 'transport' | 'wishes', label: string, map: Record<string, L2>) => <fieldset className="sm:col-span-2 lg:col-span-3"><legend className={lab}>{label}</legend><div className="flex flex-wrap gap-2">{Object.entries(map).map(([v, l]) => <button key={v} type="button" aria-pressed={f[k].includes(v)} onClick={() => flip(k, v)} className={cn('rounded-full border px-3 py-1.5 text-sm font-semibold', f[k].includes(v) ? 'border-forest-800 bg-forest-800 text-white' : 'border-ink-100 bg-white text-ink-700')}>{l.en}</button>)}</div></fieldset>;
  return (
    <form onSubmit={save} className="space-y-5 rounded-xl border border-ink-100 bg-white p-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {text('name', 'Guest name', { required: true, maxLength: 120 })}{text('phone', 'Mobile / WhatsApp', { maxLength: 30, inputMode: 'tel' })}{select('source', 'Came from', SOURCES)}
        <div className="sm:col-span-2 lg:col-span-3"><label className={lab} htmlFor="r-message">What the guest wrote (paste the whole message)</label><textarea id="r-message" rows={6} maxLength={3000} className={inputCls} value={f.message} onChange={(e) => set('message', e.target.value)} /><p className="mt-1 text-xs text-ink-500">Numbered questions in it are put into the tour plan for you to answer.</p></div>
        <fieldset className="sm:col-span-2 lg:col-span-3"><legend className={lab}>Places and nights</legend>
          <ul className="space-y-2">{f.stops.map((s, i) => <li key={i} className="flex items-center gap-2"><input className={inputCls} aria-label={`Place ${i + 1}`} placeholder="Saint Martin" value={s.place} maxLength={120} onChange={(e) => set('stops', f.stops.map((x, j) => (j === i ? { ...x, place: e.target.value } : x)))} /><input type="number" min={0} max={60} className={cn(inputCls, 'w-20 shrink-0')} aria-label={`Nights in place ${i + 1}`} value={s.nights} onChange={(e) => set('stops', f.stops.map((x, j) => (j === i ? { ...x, nights: Number(e.target.value) } : x)))} /><span className="text-sm text-ink-500">nights</span>{f.stops.length > 1 ? <button type="button" className={btn.ghost} aria-label={`Remove place ${i + 1}`} onClick={() => set('stops', f.stops.filter((_, j) => j !== i))}><Trash2 className="size-4" /></button> : null}</li>)}</ul>
          <button type="button" className={cn(btn.secondary, 'mt-2')} onClick={() => set('stops', [...f.stops, { place: '', nights: 1 }])}><Plus className="size-4" />Add place</button></fieldset>
        {select('region', 'Trip', REGIONS)}{f.region === 'international' ? select('air_ticket', 'Air ticket', AIR, 'Not known') : text('boarding', 'Starts from', { maxLength: 160, placeholder: 'Cumilla, Bishwaroad' })}
        <div><label className={lab} htmlFor="r-start">Travel date</label><DateInput id="r-start" className={inputCls} value={f.start_date} onChange={(v) => set('start_date', v)} /></div>
        <label className="flex items-center gap-2 pt-7 text-sm"><input type="checkbox" className="size-4 accent-forest-800" checked={!!f.flexible} onChange={(e) => set('flexible', e.target.checked)} />Date can move a few days</label>
        {select('group_type', 'Who is travelling', GROUPS, 'Not known')}{f.group_type === 'couple' ? text('couples', 'Couples (2 people each)', { type: 'number', min: 1, max: 200, onChange: (e) => setF((x) => ({ ...x, couples: e.target.value, adults: Number(e.target.value) * 2 || x.adults })) }) : text('adults', 'Adults', { type: 'number', min: 1, max: 500 })}{text('children', 'Children', { type: 'number', min: 0, max: 500 })}
        {f.region === 'international' ? null : ticks('transport', 'Travel by', TRANSPORT)}
        {select('stay_class', 'Kind of stay', STAY, 'Not known')}{text('rooms', 'Rooms', { type: 'number', min: 1, max: 200 })}{text('stay_wish', 'Resort or room they want', { maxLength: 255 })}
        {select('meals', 'Meals', MEALS, 'Not known')}{text('budget', 'Budget ৳', { type: 'number', min: 0 })}{select('budget_per', 'Budget is', { person: 'per person', total: 'in total' })}
        {ticks('wishes', 'They would like', WISHES)}
        {text('email', 'E-mail', { type: 'email' })}{select('locale', 'Language of the plan', { bn: 'বাংলা', en: 'English' })}
      </div>
      <button className={btn.primary} disabled={busy} data-testid="request-save">{busy ? <Loader2 className="size-4 animate-spin" /> : null}Save request</button>
    </form>
  );
}
