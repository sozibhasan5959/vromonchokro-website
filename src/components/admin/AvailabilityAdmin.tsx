'use client';

import { DateInput } from '@/components/DateInput';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, ChevronDown, Copy, FileUp, Film, ImagePlus, Link2, Loader2, Lock, Plus, RefreshCw, Save, TestTube2, Trash2, Unlock, X } from 'lucide-react';
import { MediaPicker } from './MediaPicker';
import { RoomPricingEditor, type PricingRow } from './RoomPricingEditor';
import { lowestPerPerson, pricingOf } from '@/lib/room-pricing';
import { parseVideo } from '@/lib/video';
import { useAdmin } from './AdminProvider';
import { btn, inputCls } from './ui';
import { cn } from '@/lib/cn';

function useRun() {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [busy, setBusy] = useState('');
  async function run<T = any>(key: string, path: string, init: { method?: string; body?: unknown; form?: FormData }, msg?: string | ((d: T) => string)): Promise<T | null> {
    setBusy(key);
    try {
      const d = (await api(path, init)) as T;
      if (msg) toast(typeof msg === 'function' ? msg(d) : msg);
      router.refresh();
      return d;
    } catch (e) { toast((e as Error).message, 'error'); return null; }
    finally { setBusy(''); }
  }
  return { busy, run };
}

const Spin = ({ on, icon }: { on: boolean; icon: React.ReactNode }) => (on ? <Loader2 className="size-4 animate-spin" /> : <>{icon}</>);
const Label = ({ children, hint }: { children: React.ReactNode; hint?: string }) => (
  <span className="mb-1 block text-sm font-medium text-ink-900">{children}{hint ? <span className="block text-xs font-normal text-ink-500">{hint}</span> : null}</span>
);

/* ───────── Google connection (list page) ───────── */

export type Connection = { mode: 'service_account' | 'api_key' | 'none'; email: string | null; fromEnv: boolean; canWrite: boolean; encryption: boolean; keyPresent?: boolean; keyLength?: number };

export function GoogleConnection({ info, canEdit }: { info: Connection; canEdit: boolean }) {
  const { busy, run } = useRun();
  const { toast } = useAdmin();
  const [json, setJson] = useState('');
  const [key, setKey] = useState('');
  return (
    <div className="space-y-4" data-testid="google-connection">
      {info.mode === 'service_account' ? (
        <div className="rounded-lg bg-forest-50 p-4 text-sm text-forest-900">
          <p className="font-semibold">Connected with a service account{info.fromEnv ? ' (from the server environment)' : ''}. Reading and writing are possible.</p>
          <p className="mt-2">Ask each resort to <b>share their sheet</b> with this email. <b>Viewer</b> is enough to read availability; <b>Editor</b> is needed for bookings to be written into their sheet.</p>
          <p className="mt-2 flex flex-wrap items-center gap-2">
            <code className="rounded bg-white px-2 py-1 font-mono text-[13px] text-ink-900" data-testid="sa-email">{info.email}</code>
            <button type="button" className={btn.ghost} aria-label="Copy email" onClick={() => { navigator.clipboard?.writeText(info.email || ''); toast('Email copied'); }}><Copy className="size-4" /></button>
          </p>
        </div>
      ) : info.mode === 'api_key' ? (
        <p className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900">Connected with an API key{info.fromEnv ? ' (server environment)' : ''}: <b>read-only</b>, and only for sheets set to &quot;Anyone with the link can view&quot;. To write bookings into partner sheets, add a service account.</p>
      ) : (
        <div className="rounded-lg bg-forest-50 p-4 text-sm text-forest-900" data-testid="link-mode">
          <p className="font-semibold">No Google setup needed to read availability.</p>
          <p className="mt-2">Ask the resort to open their sheet and press <b>Share &gt; General access &gt; Anyone with the link &gt; Viewer</b>. Then open the property here and paste the sheet link (open the right tab first). That is all.</p>
          <p className="mt-2 text-forest-800">Read-only: website bookings are not written into their sheet; the booking shows here and staff tell the resort. To write bookings automatically, connect a service account below (optional, one time).</p>
        </div>
      )}
      {canEdit && !info.fromEnv ? (
        <details className="rounded-lg border border-ink-100 p-4">
          <summary className="cursor-pointer text-sm font-semibold text-forest-900">{info.mode === 'none' ? 'Optional: write bookings into resort sheets (service account)' : 'Change the Google connection'}</summary>
          {!info.encryption ? (
            <div className="mt-3 rounded bg-amber-50 p-3 text-sm text-amber-900" data-testid="key-status">
              {!info.keyPresent
                ? <p><b>The running server does not see a variable named PAYMENT_ENCRYPTION_KEY.</b> In Hostinger check the name letter by letter (capitals, underscores, no space before or after), that it is saved on this website&apos;s Node.js app, then Redeploy.</p>
                : <p><b>PAYMENT_ENCRYPTION_KEY is set but has only {info.keyLength} characters.</b> It needs at least 32: paste the whole 64-character key, then Redeploy.</p>}
              <p className="mt-1">Until then keys cannot be saved here. Alternative: put the JSON in the GOOGLE_SERVICE_ACCOUNT_JSON variable instead.</p>
            </div>
          ) : null}
          <p className="mt-3 text-sm text-ink-700">Recommended: a <b>service account key</b> (JSON file from Google Cloud). Steps are in docs/AVAILABILITY_SHEETS.md. The key is encrypted on the server and never shown again.</p>
          <label className="mt-3 block"><Label>Service account key (paste the whole JSON file)</Label>
            <textarea className={cn(inputCls, 'h-28 font-mono text-xs')} value={json} onChange={(e) => setJson(e.target.value)} placeholder='{"type": "service_account", "client_email": "...", "private_key": "..."}' spellCheck={false} autoComplete="off" />
          </label>
          <button type="button" className={cn(btn.primary, 'mt-2')} disabled={!json.trim() || !!busy || !info.encryption}
            onClick={async () => { if (await run('sa', '/api/erp/availability', { method: 'POST', body: { kind: 'service_account', json } }, (d: any) => `Connected as ${d.email}`)) setJson(''); }}>
            <Spin on={busy === 'sa'} icon={<Link2 className="size-4" />} />Save service account</button>
          <div className="mt-5 border-t border-ink-100 pt-4">
            <label className="block"><Label hint="Read-only. Works only for sheets shared as 'Anyone with the link can view'.">Or a Google API key</Label>
              <input className={inputCls} value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" spellCheck={false} />
            </label>
            <button type="button" className={cn(btn.secondary, 'mt-2')} disabled={!key.trim() || !!busy || !info.encryption}
              onClick={async () => { if (await run('key', '/api/erp/availability', { method: 'POST', body: { kind: 'api_key', key } }, 'API key saved')) setKey(''); }}>
              <Spin on={busy === 'key'} icon={<Save className="size-4" />} />Save API key</button>
          </div>
          {info.mode !== 'none' ? (
            <button type="button" className={cn(btn.danger, 'mt-5')} disabled={!!busy}
              onClick={() => confirm('Remove the saved Google key? Sheets will stop syncing.') && run('rm', `/api/erp/availability?name=${info.mode === 'service_account' ? 'google_service_account' : 'google_api_key'}`, { method: 'DELETE' }, 'Google key removed')}>
              <Trash2 className="size-4" />Remove saved key</button>
          ) : null}
        </details>
      ) : null}
    </div>
  );
}

/* ───────── Property page ───────── */

export type RoomRow = {
  id: number; name_bn: string; name_en: string | null; sheet_label: string | null; units: number; max_guests: number | null;
  price_per_night: string | null; day_price?: string | null; note_bn: string | null; note_en: string | null; is_active: number; sort_order: number;
  media_json?: string | null; description_bn?: string | null; description_en?: string | null; amenities_bn?: string | null; amenities_en?: string | null;
  bed_bn?: string | null; bed_en?: string | null;
  deck?: string | null; side?: string | null; row_no?: number | null; room_no?: string | null; badge_bn?: string | null; badge_en?: string | null;
} & PricingRow;
type RoomMediaItem = { type: 'image' | 'video'; url: string };
const parseMedia = (raw?: string | null): RoomMediaItem[] => { try { const v = JSON.parse(raw || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
export type SourceRow = {
  enabled: number; spreadsheet_id: string; sheet_name: string | null; layout: string; header_row: number; list_columns: string | null;
  booked_words: string | null; free_words: string | null; write_mode: string; write_spreadsheet_id: string | null; write_sheet_name: string | null;
  sync_minutes: number; last_synced_at: string | null; last_ok_at: string | null; last_error: string | null; last_summary: string | null;
};
export type DayCell = { sheet: number; manual: number; booking: number; inv: string[]; note: string | null };

type Props = {
  property: { id: number; name: string; type: string; slug: string };
  rooms: RoomRow[]; source: SourceRow | null; days: string[]; today: string; cells: Record<number, DayCell[]>;
  month: string; prev: string | null; next: string; canEdit: boolean; canSettings: boolean; google: Connection['mode'];
  /** Deck names of a houseboat (null for resorts): rooms are placed on the boat layout by deck. */
  decks?: string[] | null;
};

export function AvailabilityAdmin(p: Props) {
  const { busy, run } = useRun();
  const [sel, setSel] = useState<{ room: number; from: string; to: string } | null>(null);
  const [units, setUnits] = useState(1);
  const [note, setNote] = useState('');
  const url = `/api/erp/availability/${p.property.id}`;
  const active = p.rooms.filter((r) => r.is_active);

  function pick(room: number, d: string, extend: boolean) {
    if (!p.canEdit || d < p.today) return;
    if (extend && sel && sel.room === room) setSel({ room, from: d < sel.from ? d : sel.from, to: d > sel.from ? d : sel.from });
    else setSel({ room, from: d, to: d });
  }

  return (
    <div className="space-y-6">
      {p.canEdit ? <SheetImport url={url} source={p.source} /> : null}
      <section className="rounded-xl border border-ink-100 bg-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {p.prev ? <a className={btn.secondary} href={`?m=${p.prev}`}>‹</a> : <span className={cn(btn.secondary, 'opacity-40')}>‹</span>}
            <h2 className="min-w-36 text-center text-lg font-bold text-forest-950" data-testid="cal-month">{new Date(`${p.month}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</h2>
            <a className={btn.secondary} href={`?m=${p.next}`}>›</a>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-ink-700">
            <span className="inline-flex items-center gap-1"><i className="size-3 rounded-sm bg-forest-100 ring-1 ring-forest-300" />Free</span>
            <span className="inline-flex items-center gap-1"><i className="size-3 rounded-sm bg-amber-100 ring-1 ring-amber-300" />Some free</span>
            <span className="inline-flex items-center gap-1"><i className="size-3 rounded-sm bg-ember-100 ring-1 ring-ember-300" />Full</span>
            <span>S = partner sheet · W = website booking · M = blocked here</span>
            {p.source ? <button type="button" className={btn.secondary} disabled={!!busy} onClick={() => run('sync', url, { method: 'POST', body: { action: 'sync' } }, (d: any) => d.summary)}><Spin on={busy === 'sync'} icon={<RefreshCw className="size-4" />} />Sync now</button> : null}
          </div>
        </div>
        {active.length ? (
          <div className="overflow-x-auto">
            <table className="border-separate border-spacing-0.5 text-xs" data-testid="avail-grid">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 min-w-40 bg-white pr-2 text-left font-semibold text-ink-500">Room (units)</th>
                  {p.days.map((d) => {
                    const dow = new Date(`${d}T00:00:00Z`).getUTCDay();
                    return <th key={d} className={cn('w-9 min-w-9 text-center font-medium', dow === 5 || dow === 6 ? 'text-ember-700' : 'text-ink-500', d === p.today && 'rounded bg-forest-800 text-white')}>{Number(d.slice(8))}<br /><span className="text-[10px] font-normal">{'SMTWTFS'[dow]}</span></th>;
                  })}
                </tr>
              </thead>
              <tbody>
                {active.map((r) => (
                  <tr key={r.id}>
                    <th scope="row" className="sticky left-0 z-10 bg-white pr-2 text-left text-sm font-semibold text-ink-900">{r.name_en || r.name_bn} <span className="font-normal text-ink-500">({r.units})</span></th>
                    {p.days.map((d, i) => {
                      const c = p.cells[r.id]?.[i] || { sheet: 0, manual: 0, booking: 0, inv: [], note: null };
                      const taken = c.sheet + c.manual + c.booking;
                      const free = Math.max(0, r.units - taken);
                      const past = d < p.today;
                      const chosen = sel && sel.room === r.id && d >= sel.from && d <= sel.to;
                      const tip = [`${d}: ${free} of ${r.units} free`, c.sheet ? `Partner sheet: ${c.sheet}` : '', c.booking ? `Website: ${c.inv.join(', ') || c.booking}` : '', c.manual ? `Blocked here: ${c.manual}${c.note ? ` (${c.note})` : ''}` : ''].filter(Boolean).join('\n');
                      return (
                        <td key={d} className="p-0">
                          <button type="button" title={tip} aria-label={tip} disabled={past || !p.canEdit} data-day={d} data-room={r.id} data-free={free}
                            onClick={(e) => pick(r.id, d, e.shiftKey || !!(sel && sel.room === r.id && sel.from === sel.to && d > sel.from))}
                            className={cn('grid h-9 w-9 place-items-center rounded text-[11px] font-bold leading-none ring-1 transition',
                              past ? 'bg-ink-50 text-ink-300 ring-ink-100' : free === 0 ? 'bg-ember-100 text-ember-800 ring-ember-300' : taken ? 'bg-amber-100 text-amber-900 ring-amber-300' : 'bg-forest-50 text-forest-800 ring-forest-200 hover:bg-forest-100',
                              chosen && 'outline outline-2 outline-offset-1 outline-river-600')}>
                            {past ? '' : taken ? <span>{c.sheet ? 'S' : ''}{c.booking ? 'W' : ''}{c.manual ? 'M' : ''}<span className="block text-[10px] font-medium">{free}/{r.units}</span></span> : free}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="rounded-lg bg-sand-100 p-4 text-sm text-ink-700">Add the rooms below first. Each room needs the same name the resort uses in its sheet.</p>}

        {p.canEdit && active.length ? (
          <div className="mt-4 rounded-lg border border-ink-100 bg-sand-50 p-4" data-testid="block-form">
            <p className="mb-3 text-sm text-ink-700">Click a day to select it; click a later day (or Shift+click) to select a range. Then block it (e.g. a phone booking the resort told you about) or free it.</p>
            <div className="grid gap-3 sm:grid-cols-6">
              <label className="sm:col-span-2"><Label>Room</Label>
                <select className={inputCls} value={sel?.room || ''} onChange={(e) => setSel({ room: Number(e.target.value), from: sel?.from || p.today, to: sel?.to || p.today })}>
                  <option value="">Pick a room</option>
                  {active.map((r) => <option key={r.id} value={r.id}>{r.name_en || r.name_bn}</option>)}
                </select></label>
              <label><Label>From</Label><DateInput className={inputCls} min={p.today} value={sel?.from || ''} onChange={(v) => sel && setSel({ ...sel, from: v, to: sel.to < v ? v : sel.to })} /></label>
              <label><Label>To (last night)</Label><DateInput className={inputCls} min={sel?.from || p.today} value={sel?.to || ''} onChange={(v) => sel && setSel({ ...sel, to: v })} /></label>
              <label><Label>Units</Label><input type="number" min={1} max={500} className={inputCls} value={units} onChange={(e) => setUnits(Math.max(1, Number(e.target.value) || 1))} /></label>
              <label><Label>Note</Label><input className={inputCls} value={note} maxLength={255} onChange={(e) => setNote(e.target.value)} placeholder="Phone booking" /></label>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className={btn.primary} disabled={!sel?.room || !!busy}
                onClick={() => sel && run('block', url, { method: 'POST', body: { action: 'block', room_id: sel.room, from: sel.from, to: sel.to, units, note } }, 'Dates blocked')}>
                <Spin on={busy === 'block'} icon={<Lock className="size-4" />} />Block</button>
              <button type="button" className={btn.secondary} disabled={!sel?.room || !!busy}
                onClick={() => sel && run('unblock', url, { method: 'POST', body: { action: 'unblock', room_id: sel.room, from: sel.from, to: sel.to } }, 'Manual blocks removed')}>
                <Spin on={busy === 'unblock'} icon={<Unlock className="size-4" />} />Remove my blocks</button>
              <p className="self-center text-xs text-ink-500">Partner-sheet days change only in the sheet. Website bookings free up when cancelled.</p>
            </div>
          </div>
        ) : null}
      </section>

      <RoomsEditor rooms={p.rooms} url={url} canEdit={p.canEdit} decks={p.decks} />
      <details className="rounded-xl border border-ink-100 bg-white">
        <summary className="cursor-pointer px-5 py-3 text-sm font-semibold text-ink-700">Advanced sheet settings (not needed normally)</summary>
        <div className="border-t border-ink-100"><SheetSource source={p.source} url={url} canEdit={p.canSettings} google={p.google} /></div>
      </details>
    </div>
  );
}

export function RoomsEditor({ rooms, url, canEdit, decks }: { rooms: RoomRow[]; url: string; canEdit: boolean; decks?: string[] | null }) {
  const [adding, setAdding] = useState(rooms.length === 0);
  return (
    <section className="rounded-xl border border-ink-100 bg-white p-5" data-testid="rooms-editor">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-500">Rooms / cabins</h2>
        {canEdit && !adding ? <button type="button" className={btn.secondary} onClick={() => setAdding(true)}><Plus className="size-4" />Add room</button> : null}
      </div>
      <div className="mb-4 grid gap-3 rounded-lg bg-forest-50 p-4 text-sm text-forest-950 md:grid-cols-3" data-testid="rooms-howto">
        <p><b>1. Add here.</b> Click <i>Add room</i> (or open a room), fill price, guests, bed, amenities, and upload photos or a video. Save.</p>
        <p><b>2. Or from the sheet.</b> Importing the resort&apos;s sheet adds every room name it finds. A tab named <b>Rooms</b> with columns Room, Units, Price, Guests, Bed, Amenities, Photo links fills the details too.</p>
        <p><b>3. Guests see it.</b> Every active room shows on the property page with its photos, and guests pick one or several rooms to book.</p>
      </div>
      <p className="mb-4 text-sm text-ink-700"><b>Units</b> = how many identical rooms of this type. <b>Name in sheet</b> = exactly how the resort writes it (for several, separate with commas: <i>Deluxe 1, Deluxe 2</i>; numbered names like &quot;Deluxe 3&quot; also match &quot;Deluxe&quot;). The price per night is what guests pay online.</p>
      <div className="space-y-3">
        {decks ? <BoatLayoutHelp rooms={rooms} decks={decks} /> : null}
        {rooms.map((r) => <RoomForm key={r.id} r={r} url={url} canEdit={canEdit} decks={decks} />)}
        {adding ? <RoomForm url={url} canEdit={canEdit} decks={decks} onDone={() => setAdding(false)} /> : null}
      </div>
    </section>
  );
}

/** Houseboats: how the cabins sit on the boat layout the website draws, and which rooms are on no deck yet. */
function BoatLayoutHelp({ rooms, decks }: { rooms: RoomRow[]; decks: string[] }) {
  const norm = (x: string) => x.trim().toLowerCase();
  const off = rooms.filter((r) => r.is_active && !(r.deck && decks.some((d) => norm(d) === norm(r.deck!))));
  return (
    <div className="rounded-lg border border-forest-100 bg-white p-4 text-sm text-ink-700" data-testid="boat-layout-help">
      <p className="font-semibold text-forest-950">Boat layout on the website</p>
      {decks.length ? (
        <p className="mt-1">Decks: {decks.map((d) => <b key={d} className="mr-1 rounded bg-forest-50 px-1.5 py-0.5 text-forest-900">{d}</b>)}. Open a cabin and set <b>Deck</b>, <b>Side</b> (left / right of the walkway, or across the full width) and <b>Row</b> (1 = front of the boat). Left empty, cabins fill rows left, right, left, right in their order.</p>
      ) : <p className="mt-1">Add the boat&apos;s decks (Main deck, Upper deck …) in <i>Edit houseboat → Decks</i>. With one deck or none, every cabin shows on one deck.</p>}
      {decks.length > 1 && off.length ? <p className="mt-1 text-ember-700">Not on a deck yet (shown on the first deck): {off.map((r) => r.name_en || r.name_bn).join(', ')}</p> : null}
    </div>
  );
}

function RoomForm({ r, url, canEdit, onDone, decks }: { r?: RoomRow; url: string; canEdit: boolean; onDone?: () => void; decks?: string[] | null }) {
  const { busy, run } = useRun();
  const [media, setMedia] = useState<RoomMediaItem[]>(() => parseMedia(r?.media_json));
  const [open, setOpen] = useState(!r);
  const [mode, setMode] = useState<'room' | 'person'>(r?.pricing_mode === 'person' ? 'person' : 'room');
  const [maxG, setMaxG] = useState(Number(r?.max_guests) || 0);
  useEffect(() => { if (r && location.hash === `#room-${r.id}`) { setOpen(true); document.getElementById(`room-${r.id}`)?.scrollIntoView({ block: 'start' }); } }, [r]);
  const cover = media.find((m) => m.type === 'image')?.url;
  return (
    <form id={r ? `room-${r.id}` : undefined} className={cn('scroll-mt-24 rounded-lg border', r && !r.is_active ? 'border-dashed border-ink-200 bg-ink-50' : 'border-ink-100')} data-testid="room-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget));
        if (await run('save', url, { method: 'POST', body: { action: 'room', room_id: r?.id, ...f, media, is_active: f.is_active === '1' } }, r ? 'Room saved' : 'Room added')) onDone?.();
      }}>
      {r ? (
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-3 p-3 text-left">
          {cover ? <img src={cover} alt="" className="size-12 shrink-0 rounded-md object-cover" /> : <span className="grid size-12 shrink-0 place-items-center rounded-md bg-sand-100 text-ink-400"><ImagePlus className="size-5" /></span>}
          <span className="min-w-0 flex-1">
            <b className="block truncate text-ink-900">{r.name_en || r.name_bn}</b>
            <span className="text-xs text-ink-500">{r.units} unit{r.units === 1 ? '' : 's'} · {r.max_guests ? `${r.max_guests} guests · ` : ''}{r.pricing_mode === 'person' ? `per person from BDT ${lowestPerPerson(pricingOf(r)).toLocaleString()}${r.allow_share ? ' · shared' : ''}` : r.price_per_night ? `BDT ${Number(r.price_per_night).toLocaleString()}` : 'property price'}{Number(r.day_price) ? ` · day trip BDT ${Number(r.day_price).toLocaleString()}` : ''} · {media.length} photo/video{r.is_active ? '' : ' · hidden'}</span>
          </span>
          <ChevronDown className={cn('size-5 text-ink-400 transition', open && 'rotate-180')} />
        </button>
      ) : null}
      <fieldset disabled={!canEdit} className={cn('grid gap-3 p-3 sm:grid-cols-12', r && 'border-t border-ink-100', !open && 'hidden')}>
        <label className="sm:col-span-3"><Label>Name (Bangla)</Label><input name="name_bn" className={inputCls} defaultValue={r?.name_bn || ''} required maxLength={160} /></label>
        <label className="sm:col-span-3"><Label>Name (English)</Label><input name="name_en" className={inputCls} defaultValue={r?.name_en || ''} maxLength={160} /></label>
        <label className="sm:col-span-3"><Label>Name in sheet</Label><input name="sheet_label" className={inputCls} defaultValue={r?.sheet_label || ''} maxLength={160} placeholder="Same as English name" /></label>
        <label className="sm:col-span-1"><Label>Units</Label><input name="units" type="number" min={1} max={500} className={inputCls} defaultValue={r?.units ?? 1} /></label>
        <label className="sm:col-span-2"><Label>Max guests</Label><input name="max_guests" type="number" min={1} max={100} className={inputCls} defaultValue={r?.max_guests ?? ''} onChange={(e) => setMaxG(Number(e.target.value) || 0)} /></label>
        <label className="sm:col-span-3"><Label hint={mode === 'person' ? 'for staff bookings' : 'overnight stay'}>{mode === 'person' ? 'Whole room price / night' : 'Price per night (BDT)'}</Label><input name="price_per_night" type="number" min={0} step="0.01" className={inputCls} defaultValue={r?.price_per_night ? Number(r.price_per_night) : ''} placeholder="Property price if empty" /></label>
        <label className="sm:col-span-3"><Label hint={mode === 'person' ? 'per person, same-day return' : 'per room, same-day return'}>Day trip price</Label><input name="day_price" type="number" min={0} step="0.01" className={inputCls} defaultValue={r?.day_price ? Number(r.day_price) : ''} placeholder="One night's price if empty" data-testid="day-price" /></label>
        <RoomPricingEditor r={r} mode={mode} onMode={setMode} maxGuests={maxG} />
        <label className="sm:col-span-3"><Label>Bed (Bangla)</Label><input name="bed_bn" className={inputCls} defaultValue={r?.bed_bn || ''} maxLength={120} placeholder="১টি কিং বেড" /></label>
        <label className="sm:col-span-3"><Label>Bed (English)</Label><input name="bed_en" className={inputCls} defaultValue={r?.bed_en || ''} maxLength={120} placeholder="1 king bed" /></label>
        {decks ? (
          <div className="grid gap-3 rounded-lg bg-forest-50/60 p-3 sm:col-span-12 sm:grid-cols-12" data-testid="room-place">
            <p className="text-xs font-semibold uppercase tracking-wide text-forest-800 sm:col-span-12">Place on the boat layout</p>
            <label className="sm:col-span-3"><Label>Deck</Label><input name="deck" list="vc-decks" className={inputCls} defaultValue={r?.deck || decks[0] || ''} maxLength={60} placeholder="Main deck" /></label>
            <label className="sm:col-span-3"><Label>Side of the walkway</Label><select name="side" className={inputCls} defaultValue={r?.side || ''}><option value="">Automatic</option><option value="left">Left</option><option value="right">Right</option><option value="center">Full width (across)</option></select></label>
            <label className="sm:col-span-2"><Label hint="1 = front">Row</Label><input name="row_no" type="number" min={1} max={200} className={inputCls} defaultValue={r?.row_no ?? ''} placeholder="Auto" /></label>
            <label className="sm:col-span-2"><Label>Cabin no.</Label><input name="room_no" className={inputCls} defaultValue={r?.room_no || ''} maxLength={20} placeholder="101" /></label>
            <label className="sm:col-span-1"><Label>Tag (বাংলা)</Label><input name="badge_bn" className={inputCls} defaultValue={r?.badge_bn || ''} maxLength={40} placeholder="এসি" /></label>
            <label className="sm:col-span-1"><Label>Tag (Eng)</Label><input name="badge_en" className={inputCls} defaultValue={r?.badge_en || ''} maxLength={40} placeholder="AC" /></label>
            <datalist id="vc-decks">{decks.map((d) => <option key={d} value={d} />)}</datalist>
          </div>
        ) : null}
        <label className="sm:col-span-1"><Label>Order</Label><input name="sort_order" type="number" className={inputCls} defaultValue={r?.sort_order ?? 0} /></label>
        <label className="sm:col-span-2"><Label>Active</Label><select name="is_active" className={inputCls} defaultValue={r && !r.is_active ? '0' : '1'}><option value="1">Yes</option><option value="0">No (hidden)</option></select></label>
        <label className="sm:col-span-6"><Label>Short note (Bangla)</Label><input name="note_bn" className={inputCls} defaultValue={r?.note_bn || ''} maxLength={255} placeholder="লেক ভিউ, এসি" /></label>
        <label className="sm:col-span-6"><Label>Short note (English)</Label><input name="note_en" className={inputCls} defaultValue={r?.note_en || ''} maxLength={255} placeholder="Lake view, AC" /></label>
        <label className="sm:col-span-6"><Label>Description (Bangla)</Label><textarea name="description_bn" rows={3} className={inputCls} defaultValue={r?.description_bn || ''} maxLength={4000} /></label>
        <label className="sm:col-span-6"><Label>Description (English)</Label><textarea name="description_en" rows={3} className={inputCls} defaultValue={r?.description_en || ''} maxLength={4000} /></label>
        <label className="sm:col-span-6"><Label hint="One per line">Amenities (Bangla)</Label><textarea name="amenities_bn" rows={4} className={inputCls} defaultValue={r?.amenities_bn || ''} maxLength={2000} placeholder={'এসি\nঅ্যাটাচড বাথরুম\nবারান্দা'} /></label>
        <label className="sm:col-span-6"><Label hint="One per line">Amenities (English)</Label><textarea name="amenities_en" rows={4} className={inputCls} defaultValue={r?.amenities_en || ''} maxLength={2000} placeholder={'AC\nAttached bathroom\nBalcony'} /></label>
        <div className="sm:col-span-12"><Label hint="Upload from the device (photos become WebP), pick from the library, or paste a Cloudinary / YouTube link. The first photo is the room's cover.">Photos and video</Label><RoomMediaEditor value={media} onChange={setMedia} /></div>
        {canEdit ? (
          <div className="flex flex-wrap items-end gap-2 sm:col-span-12">
            <button className={btn.primary} disabled={!!busy}><Spin on={busy === 'save'} icon={<Check className="size-4" />} />{r ? 'Save room' : 'Add room'}</button>
            {r ? <button type="button" className={btn.danger} disabled={!!busy} onClick={() => confirm(`Delete ${r.name_en || r.name_bn}?`) && run('del', url, { method: 'POST', body: { action: 'deleteRoom', room_id: r.id } }, 'Room deleted')}><Trash2 className="size-4" />Delete</button>
              : <button type="button" className={btn.secondary} onClick={onDone}>Cancel</button>}
          </div>
        ) : null}
      </fieldset>
    </form>
  );
}

function RoomMediaEditor({ value, onChange }: { value: RoomMediaItem[]; onChange: (v: RoomMediaItem[]) => void }) {
  const [pick, setPick] = useState<'image' | 'video' | null>(null);
  const [link, setLink] = useState('');
  const add = (items: RoomMediaItem[]) => onChange([...value, ...items.filter((m) => !value.some((x) => x.url === m.url))].slice(0, 40));
  const move = (i: number, d: number) => { const n = [...value]; [n[i], n[i + d]] = [n[i + d], n[i]]; onChange(n); };
  const addLink = () => {
    const u = link.trim();
    if (!u) return;
    const video = !!parseVideo(u) && !/\.(jpe?g|png|webp|avif|gif)(\?|$)/i.test(u) && !/\/image\/upload\//.test(u);
    add([{ type: video ? 'video' : 'image', url: u }]);
    setLink('');
  };
  return (
    <div>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {value.map((m, i) => {
          const v = m.type === 'video' ? parseVideo(m.url) : null;
          const thumb = m.type === 'image' ? m.url : v?.thumb;
          return (
            <li key={m.url} className="group relative aspect-square overflow-hidden rounded-md border border-ink-100 bg-sand-100">
              {thumb ? <img src={thumb} alt="" className="size-full object-cover" loading="lazy" /> : <span className="grid size-full place-items-center text-ink-500"><Film className="size-6" /></span>}
              {m.type === 'video' ? <span className="absolute left-1 top-1 rounded bg-black/70 px-1.5 text-[10px] font-semibold text-white">{v?.label || 'Video'}</span> : i === value.findIndex((x) => x.type === 'image') ? <span className="absolute left-1 top-1 rounded bg-forest-700 px-1.5 text-[10px] font-semibold text-white">Cover</span> : null}
              <div className="absolute inset-x-1 bottom-1 flex justify-between">
                <button type="button" disabled={i === 0} onClick={() => move(i, -1)} className="rounded bg-white/90 px-1.5 text-xs disabled:opacity-40" aria-label="Move left">←</button>
                <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} className="rounded bg-white/90 px-1.5 text-ember-700" aria-label="Remove"><X className="size-3.5" /></button>
                <button type="button" disabled={i === value.length - 1} onClick={() => move(i, 1)} className="rounded bg-white/90 px-1.5 text-xs disabled:opacity-40" aria-label="Move right">→</button>
              </div>
            </li>
          );
        })}
        <li><button type="button" onClick={() => setPick('image')} className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed border-ink-100 text-xs text-ink-500 hover:border-forest-600"><ImagePlus className="size-5" />Photos</button></li>
        <li><button type="button" onClick={() => setPick('video')} className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed border-ink-100 text-xs text-ink-500 hover:border-forest-600"><Film className="size-5" />Video</button></li>
      </ul>
      <div className="mt-2 flex gap-2">
        <input value={link} onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addLink(); } }} className={inputCls} placeholder="https://res.cloudinary.com/…  or  https://youtu.be/…" aria-label="Photo or video link" />
        <button type="button" className={btn.secondary} onClick={addLink} disabled={!link.trim()}><Plus className="size-4" />Add link</button>
      </div>
      <MediaPicker kind={pick || 'image'} multiple={pick === 'image'} open={!!pick} onClose={() => setPick(null)} onPick={(ps) => add(ps.map((url) => ({ type: pick || 'image', url })))} />
    </div>
  );
}

type ImportResult = {
  layout: string; tab: string; rooms: { id: number; name: string; found: number }[]; created: string[];
  booked: number; unmatched: string[]; next: { day: string; room: string }[]; auto: boolean;
  roomsTab?: { tab: string; updated: string[]; created: string[] } | null; writeTo?: string | null;
};

/** The simple way: paste the Google Sheet link or upload the Excel file, press one button. */
export function SheetImport({ url, source: s }: { url: string; source: SourceRow | null }) {
  const { busy, run } = useRun();
  const [res, setRes] = useState<ImportResult | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const fromLink = s?.enabled && s.spreadsheet_id !== 'uploaded-file';
  async function go(form: FormData, key: string) {
    const d = await run<ImportResult>(key, `${url}/import`, { method: 'POST', form }, (x) => `Imported: ${x.rooms.length} rooms, ${x.booked} booked room-nights`);
    if (d) setRes(d);
  }
  return (
    <section className="rounded-xl border-2 border-forest-200 bg-white p-5" data-testid="sheet-import">
      <h2 className="text-base font-semibold text-ink-900">Update rooms and booked days from the resort&apos;s sheet</h2>
      <p className="mt-1 text-sm text-ink-600">Paste the Google Sheet link, or upload the Excel file. Rooms and booked days are filled in by themselves. No other settings needed.</p>
      {s?.last_summary || s?.last_error ? (
        <p className={cn('mt-3 rounded-lg px-3 py-2 text-sm', s.last_error ? 'bg-ember-50 text-ember-800' : 'bg-forest-50 text-forest-900')} data-testid="import-status">
          {s.last_error ? `Last update failed: ${s.last_error}` : `Last update: ${s.last_summary}`} · {s.last_ok_at || ''}
          {fromLink ? ' · updates by itself from the link every few minutes' : ' · from an uploaded file: upload again after the sheet changes'}
        </p>
      ) : null}
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <form className="rounded-lg bg-ink-50 p-4" onSubmit={(e) => { e.preventDefault(); void go(new FormData(e.currentTarget), 'link'); }}>
          <p className="mb-2 text-sm font-semibold">1. Google Sheet link</p>
          <input name="link" aria-label="Google Sheet link" className={inputCls} placeholder="https://docs.google.com/spreadsheets/d/..." required />
          <p className="mt-1 text-xs text-ink-500">The sheet must be shared as Share &gt; &quot;Anyone with the link&quot; &gt; Viewer. Keeps updating by itself. To also write website bookings into the sheet, share it with the service account email (Room availability page) as Editor.</p>
          <button className={cn(btn.primary, 'mt-3')} disabled={!!busy}><Spin on={busy === 'link'} icon={<Link2 className="size-4" />} />Import from link</button>
        </form>
        <form className="rounded-lg bg-ink-50 p-4" onSubmit={(e) => { e.preventDefault(); if (!file) return; const f = new FormData(); f.set('file', file); void go(f, 'file'); }}>
          <p className="mb-2 text-sm font-semibold">2. Or upload the Excel file</p>
          <input type="file" aria-label="Excel file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" className="block w-full text-sm" onChange={(e) => setFile(e.target.files?.[0] || null)} />
          <p className="mt-1 text-xs text-ink-500">In Google Sheets: File &gt; Download &gt; Microsoft Excel (.xlsx). Upload again whenever the sheet changes.</p>
          <button className={cn(btn.primary, 'mt-3')} disabled={!!busy || !file}><Spin on={busy === 'file'} icon={<FileUp className="size-4" />} />Upload and import</button>
        </form>
      </div>
      {res ? (
        <div className="mt-4 space-y-2 rounded-lg border border-forest-200 bg-forest-50 p-4 text-sm text-forest-950" data-testid="import-result">
          <p className="font-semibold">Done. {res.rooms.filter((r) => r.found).length} rooms found, {res.booked} booked room-nights saved{res.tab ? ` (from ${res.tab})` : ''}.</p>
          {res.roomsTab ? <p data-testid="rooms-tab-result"><b>Room details from the &quot;{res.roomsTab.tab}&quot; tab:</b> {res.roomsTab.updated.length + res.roomsTab.created.length} rooms updated (price, guests, bed, photos where filled).</p> : null}
          <p className={res.writeTo ? '' : 'text-amber-900'} data-testid="write-result">{res.writeTo ? <>Website and ERP bookings will be written to the <b>{res.writeTo}</b> tab of this sheet (keep it shared with the service account email as Editor).</> : <>Bookings are <b>not</b> written back to this sheet yet. {res.auto ? 'Save a Google service account (Room availability page) and share the sheet with its email as Editor, then import again.' : 'An uploaded file cannot be written to; use the Google Sheet link.'}</>}</p>
          {res.created.length ? <p className="text-amber-900"><b>New rooms added from the sheet:</b> {res.created.join(', ')}. Set their price and guests below (Rooms), otherwise guests cannot book them online.</p> : null}
          <ul className="flex flex-wrap gap-2">{res.rooms.map((r) => <li key={r.id} className={cn('rounded-full px-3 py-1 text-xs font-semibold', r.found ? 'bg-white text-forest-800' : 'bg-ember-50 text-ember-700')}>{r.name}: {r.found ? 'found' : 'not in sheet'}</li>)}</ul>
          {res.unmatched.length ? <p className="text-amber-900"><b>Names in the sheet that match no room:</b> {res.unmatched.join(', ')}</p> : null}
          {res.next.length ? <p><b>Booked from today:</b> {res.next.map((x) => `${x.day.slice(8, 10)}/${x.day.slice(5, 7)} ${x.room}`).join(' · ')}</p> : <p>No booked days from today on.</p>}
        </div>
      ) : null}
    </section>
  );
}

type TestResult = {
  ok: boolean; error: string | null; tab: string; tabs: string[]; rows: number; badDates: number; unmatched: string[]; booked: number;
  matched: { id: number; name: string; found: number }[]; sample: string[][]; next: { day: string; room: string }[];
};

function SheetSource({ source: s, url, canEdit, google }: { source: SourceRow | null; url: string; canEdit: boolean; google: Connection['mode'] }) {
  const { busy, run } = useRun();
  const [test, setTest] = useState<TestResult | null>(null);
  let lc: Record<string, string> = {};
  try { lc = JSON.parse(s?.list_columns || '{}'); } catch { /* empty */ }
  const [layout, setLayout] = useState<string>(lc._layout === 'day_blocks' ? 'day_blocks' : s?.layout || 'dates_rows');
  const [writeMode, setWriteMode] = useState(s?.write_mode || 'none');
  const blocks = layout === 'day_blocks';
  const body = (form: HTMLFormElement) => Object.fromEntries(new FormData(form));
  const sheetUrl = (id: string | null, gid?: string) => (id && id !== 'uploaded-file' ? `https://docs.google.com/spreadsheets/d/${id}/edit${gid ? `#gid=${gid}` : ''}` : '');
  const canWrite = google === 'service_account';

  return (
    <section className="rounded-xl border border-ink-100 bg-white p-5" data-testid="sheet-source">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-500">Partner Google Sheet</h2>
      {s ? (
        <div className={cn('mb-4 rounded-lg p-3 text-sm', s.last_error ? 'bg-ember-50 text-ember-800' : 'bg-forest-50 text-forest-900')} data-testid="sync-status">
          {s.last_error ? <p><b>Last sync failed:</b> {s.last_error}</p> : <p><b>Last sync:</b> {s.last_summary || '–'}</p>}
          <p className="mt-1 text-xs opacity-80">Checked {s.last_synced_at || 'never'} · last success {s.last_ok_at || 'never'} · every {s.sync_minutes} min while people browse{s.enabled ? '' : ' · PAUSED'}</p>
        </div>
      ) : <p className="mb-4 text-sm text-ink-700">No sheet connected. Without one, the calendar shows only manual blocks and website bookings.</p>}
      {canEdit ? (
        <form onSubmit={async (e) => { e.preventDefault(); const d = await run<{ sync: { ok: boolean; summary: string } | null }>('save', url, { method: 'POST', body: { action: 'source', ...body(e.currentTarget), enabled: (e.currentTarget.elements.namedItem('enabled') as HTMLInputElement).checked } }, (x) => x.sync ? (x.sync.ok ? `Saved. ${x.sync.summary}` : `Saved, but sync failed: ${x.sync.summary}`) : 'Saved'); if (d) setTest(null); }}>
          <div className="grid gap-4 sm:grid-cols-6">
            <label className="sm:col-span-4"><Label hint={canWrite ? 'Open the right tab, copy the link. The resort shares the sheet with the service account email, or as "Anyone with the link > Viewer".' : 'Open the right tab, copy the browser link. The resort sets Share > "Anyone with the link" > Viewer.'}>Sheet link</Label><input name="spreadsheet" className={inputCls} defaultValue={sheetUrl(s?.spreadsheet_id || null, lc._gid)} required placeholder="https://docs.google.com/spreadsheets/d/..." /></label>
            {blocks ? <p className="self-end pb-2 text-xs text-ink-500 sm:col-span-2">Every tab is read (one tab per month), so new months appear by themselves.</p>
              : <label className="sm:col-span-2"><Label hint={canWrite ? 'Empty = first tab' : 'Not needed: the link picks the tab'}>Tab name</Label><input name="sheet_name" className={inputCls} defaultValue={s?.sheet_name || ''} maxLength={120} /></label>}
            <label className="sm:col-span-3"><Label>How the sheet is laid out</Label>
              <select name="layout" className={inputCls} value={layout} onChange={(e) => setLayout(e.target.value)}>
                <option value="dates_rows">Dates down the side, one column per room</option>
                <option value="dates_cols">Dates across the top, one row per room</option>
                <option value="booking_list">A list of bookings (room, check-in, check-out)</option>
                <option value="day_blocks">Day by day: a block per date, month tabs</option>
              </select></label>
            {blocks ? <p className="self-end pb-2 text-xs text-ink-500 sm:col-span-1">Header rows are found by themselves.</p>
              : <label className="sm:col-span-1"><Label>Header row</Label><input name="header_row" type="number" min={1} max={50} className={inputCls} defaultValue={s?.header_row ?? 1} /></label>}
            <label className="sm:col-span-2"><Label>Re-check every (minutes)</Label><input name="sync_minutes" type="number" min={2} max={1440} className={inputCls} defaultValue={s?.sync_minutes ?? 5} /></label>
            {layout === 'booking_list' ? (
              <>
                <p className="text-sm text-ink-700 sm:col-span-6">Column headers (leave empty to detect &quot;Room&quot;, &quot;Check-in&quot;, &quot;Check-out&quot;, &quot;Status&quot; automatically, in English or Bangla):</p>
                {(['room', 'check_in', 'check_out', 'status'] as const).map((k) => (
                  <label key={k} className="sm:col-span-3 lg:col-span-1 xl:col-span-1"><Label>{k.replace('_', '-')} column</Label><input name={`col_${k}`} className={inputCls} defaultValue={lc[k] || ''} maxLength={60} /></label>
                ))}
              </>
            ) : null}
            {blocks ? (
              <div className="text-sm text-ink-700 sm:col-span-6">Columns are detected from the header (তারিখ / Date, কেবিন / Room, Booking / Status). Only if detection fails, type the exact header text:
                {(['check_in', 'room', 'status'] as const).map((k) => (
                  <label key={k} className="mt-2 inline-block w-full pr-2 align-top sm:w-1/3"><Label>{k === 'check_in' ? 'Date' : k === 'room' ? 'Room' : 'Status'} column header</Label><input name={`col_${k}`} className={inputCls} defaultValue={lc[k] || ''} maxLength={60} /></label>
                ))}
              </div>
            ) : null}
            <label className="sm:col-span-3"><Label hint={layout === 'booking_list' ? 'Status values that count as booked. Empty = every row counts unless cancelled.' : blocks ? 'Empty = any status except Available/free words is booked.' : 'Empty = any filled cell is booked.'}>Words that mean booked</Label><input name="booked_words" className={inputCls} defaultValue={s?.booked_words || ''} placeholder="booked, confirmed, বুকড" /></label>
            <label className="sm:col-span-3"><Label hint="Default: available, free, vacant, ফাঁকা, খালি, -">Words that mean free</Label><input name="free_words" className={inputCls} defaultValue={s?.free_words || ''} /></label>
            <label className="sm:col-span-3"><Label hint={blocks ? 'This layout is read only: staff tell the resort (or add rows to a separate agency sheet).' : canWrite ? 'The resort must give the service account Editor access.' : 'Writing needs the optional service account (Room availability page).'}>When a guest pays online</Label>
              <select name="write_mode" className={inputCls} value={writeMode} onChange={(e) => setWriteMode(e.target.value)}>
                <option value="none">Don&apos;t write to the sheet (staff tell the resort)</option>
                <option value="mark_cell" disabled={layout === 'booking_list' || blocks || !canWrite}>Write the booking into the room&apos;s empty cells</option>
                <option value="append_row" disabled={!canWrite}>Add a row to a booking list</option>
              </select></label>
            {writeMode === 'append_row' ? (
              <>
                <label className="sm:col-span-2"><Label hint="Empty = the same sheet">Write to sheet link</Label><input name="write_spreadsheet" className={inputCls} defaultValue={s?.write_spreadsheet_id && s.write_spreadsheet_id !== s.spreadsheet_id ? sheetUrl(s.write_spreadsheet_id) : ''} /></label>
                <label className="sm:col-span-1"><Label>Tab</Label><input name="write_sheet_name" className={inputCls} defaultValue={s?.write_sheet_name || ''} placeholder="Website bookings" /></label>
              </>
            ) : null}
            <label className="flex items-center gap-2 text-sm font-medium sm:col-span-6"><input type="checkbox" name="enabled" value="1" defaultChecked={s ? !!s.enabled : true} className="size-4" />Sync is on</label>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className={btn.secondary} disabled={!!busy}
              onClick={async (e) => { const d = await run<TestResult>('test', url, { method: 'POST', body: { action: 'test', ...body(e.currentTarget.form!) } }); if (d) setTest(d); }}>
              <Spin on={busy === 'test'} icon={<TestTube2 className="size-4" />} />Test (read without saving)</button>
            <button className={btn.primary} disabled={!!busy}><Spin on={busy === 'save'} icon={<Save className="size-4" />} />Save and sync</button>
            {s ? <button type="button" className={btn.danger} disabled={!!busy} onClick={() => confirm('Disconnect this sheet? Days from the sheet will show as free.') && run('dis', url, { method: 'POST', body: { action: 'disconnect' } }, 'Sheet disconnected')}><Trash2 className="size-4" />Disconnect</button> : null}
          </div>
        </form>
      ) : s ? <p className="text-sm text-ink-500">Only admins can change the sheet settings.</p> : null}

      {test ? (
        <div className="mt-5 space-y-3 rounded-lg border border-ink-100 p-4 text-sm" data-testid="sheet-test">
          {test.error ? <p className="font-semibold text-ember-700">{test.error}</p> : <p className="font-semibold text-forest-900">Read {test.rows} rows from &quot;{test.tab}&quot;: {test.booked} booked room-nights found.</p>}
          <p className="text-ink-700">Tabs in this sheet: {test.tabs.join(', ')}</p>
          <ul className="flex flex-wrap gap-2">{test.matched.map((m) => <li key={m.id} className={cn('rounded-full px-3 py-1 text-xs font-semibold', m.found ? 'bg-forest-100 text-forest-800' : 'bg-ember-50 text-ember-700')}>{m.name}: {m.found ? 'found' : 'NOT found'}</li>)}</ul>
          {test.unmatched.length ? <p className="text-amber-800"><b>Names in the sheet that match no room:</b> {test.unmatched.join(', ')}. Add them as a room or as its &quot;Name in sheet&quot;.</p> : null}
          {test.badDates ? <p className="text-amber-800">{test.badDates} rows had no date we could read.</p> : null}
          {test.next.length ? <p className="text-ink-700"><b>Booked in the next 14 days:</b> {test.next.map((x) => `${x.day.slice(5)} ${x.room}`).join(' · ')}</p> : null}
          <div className="overflow-x-auto"><table className="text-xs"><tbody>{test.sample.map((row, i) => <tr key={i}>{row.map((c, j) => <td key={j} className="border border-ink-100 px-2 py-1">{c}</td>)}</tr>)}</tbody></table></div>
        </div>
      ) : null}
    </section>
  );
}

/** Booking detail: retry writing a room booking into the partner sheet. */
export function SheetRetry({ id, status }: { id: number; status: string }) {
  const { busy, run } = useRun();
  if (status !== 'failed' && status !== 'conflict') return null;
  return (
    <button type="button" className={btn.secondary} disabled={!!busy}
      onClick={() => run('retry', `/api/erp/bookings/${id}/sheet`, { method: 'POST' }, (d: any) => (d.ok ? 'Written to the sheet' : `Still ${d.sheet_status}: ${d.sheet_error || ''}`))}>
      <Spin on={busy === 'retry'} icon={<RefreshCw className="size-4" />} />Check the sheet again</button>
  );
}

export function SheetBadge({ s, note }: { s: string; note?: string | null }) {
  if (s === 'done' && note?.startsWith('Not written')) return <span className="inline-block whitespace-nowrap rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">Tell the resort</span>;
  const map: Record<string, [string, string]> = {
    none: ['Not yet', 'bg-sand-200 text-ink-700'], pending: ['Writing…', 'bg-river-100 text-river-800'], done: ['Done', 'bg-forest-100 text-forest-800'],
    failed: ['Write failed', 'bg-ember-50 text-ember-700'], conflict: ['CONFLICT', 'bg-ember-600 text-white'],
  };
  const [l, c] = map[s] || map.none;
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${c}`}>{l}</span>;
}
