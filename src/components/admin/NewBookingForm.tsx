'use client';

import { DateInput } from '@/components/DateInput';
import { PackagePicker, ShotInput } from './PackagePicker';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BedDouble, CalendarDays, ConciergeBell, Loader2, Minus, Plus, ReceiptText, Trash2, User, UtensilsCrossed, Users, Wallet } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useAdmin } from './AdminProvider';
import { btn, inputCls } from './ui';

type Staff = { id: number; name: string; role: string; job_title?: string | null };
type Option = { key: string; label: string; type: string; price: number | null };
type CatalogItem = { id: number; kind: string; name: string; unit: string | null; price: number };
type RoomRow = { id: number; name: string; units: number; max_guests: number | null; active: boolean; price: number; day_rate?: boolean; free: number | null };
type Line = { uid: number; kind: string; label: string; unit: string; qty: string; rate: string };

const TYPES = [
  { v: 'tour', l: 'Tour package' }, { v: 'resort', l: 'Resort' }, { v: 'houseboat', l: 'Houseboat' },
  { v: 'visa', l: 'Visa service' }, { v: 'event', l: 'Event' }, { v: 'ticket', l: 'Ticket (air, bus, train, launch)' }, { v: 'custom', l: 'Custom / other' },
];
const PLACEHOLDER: Record<string, string> = {
  tour: 'Pick a package or type any tour', resort: 'Pick a resort or type any resort / hotel', houseboat: 'Pick a houseboat or type any boat',
  visa: 'Pick a visa or type any visa service', event: 'Pick an event or type any event', ticket: 'e.g. Dhaka to Bangkok return, Biman, 12 Jan', custom: 'e.g. Nepal 5 days, car rental',
};
const SOURCES = [['phone', 'Phone call'], ['walk_in', 'Office walk-in'], ['whatsapp', 'WhatsApp'], ['facebook', 'Facebook'], ['website', 'Website'], ['other', 'Other']];
const METHODS = [['cash', 'Cash'], ['bkash', 'bKash'], ['nagad', 'Nagad'], ['rocket', 'Rocket'], ['bank', 'Bank'], ['card', 'Card'], ['other', 'Other']];
const KIND_LABEL: Record<string, string> = { service: 'Service', food: 'Food', transport: 'Transport', ticket: 'Ticket / activity', other: 'Other' };
const tk = (n: number) => `৳${Math.round(n).toLocaleString('en-IN')}`;
const staffLabel = (s: Staff) => `${s.name}${s.job_title ? ` · ${s.job_title}` : ` · ${s.role.replace('_', ' ')}`}`;
let uidSeq = 1;

function Section({ icon, title, hint, children, aside }: { icon: React.ReactNode; title: string; hint?: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-ink-100 bg-white p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-forest-50 text-forest-800">{icon}</span>
          <div><h2 className="font-semibold text-ink-900">{title}</h2>{hint ? <p className="text-xs text-ink-500">{hint}</p> : null}</div>
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}
const F = ({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) => (
  <label className={cn('block text-sm', className)}><span className="mb-1 block font-medium text-ink-700">{label}</span>{children}</label>
);

/** One page for bookings taken by phone, WhatsApp or at the office: package or rooms, services, food, advance, team. */
export function NewBookingForm({ options, staff, me, catalog, canVerify, canAssign }: { options: Option[]; staff: Staff[]; me: { id: number; name: string }; catalog: CatalogItem[]; canVerify: boolean; canAssign: boolean }) {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [type, setType] = useState('tour');
  const [item, setItem] = useState('');
  const [title, setTitle] = useState('');
  const [shot, setShot] = useState<File | null>(null);
  const [ci, setCi] = useState('');
  const [co, setCo] = useState('');
  const [adults, setAdults] = useState('2');
  const [children, setChildren] = useState('0');
  const [rate, setRate] = useState('');
  const [qty, setQty] = useState('');
  const [discount, setDiscount] = useState('0');
  const [rooms, setRooms] = useState<RoomRow[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(false);
  const [pick, setPick] = useState<Record<number, { qty: number; price: string }>>({});
  const [lines, setLines] = useState<Line[]>([]);
  const [adv, setAdv] = useState({ amount: '', method: 'cash', trx_id: '', sender: '' });
  const [confirmNow, setConfirmNow] = useState(true);

  const stay = type === 'resort' || type === 'houseboat';
  const list = options.filter((o) => o.type === type);
  const sel = options.find((o) => o.key === item);
  const dayTrip = !!ci && ci === co;
  /** Same day in and out (day-long trip) is charged as one night. */
  const nights = dayTrip ? 1 : ci && co && co > ci ? Math.round((Date.parse(co) - Date.parse(ci)) / 86400000) : 0;

  // Rooms of the chosen resort / houseboat, with free units for the dates.
  useEffect(() => {
    if (!stay || !item) { setRooms([]); return; }
    let live = true;
    setRoomsLoading(true);
    api(`/api/erp/bookings/rooms?item=${encodeURIComponent(item)}${nights ? `&ci=${ci}&co=${co}` : ''}`, { method: 'GET' })
      .then((d: { rooms: RoomRow[] }) => { if (live) setRooms(d.rooms); })
      .catch(() => { if (live) setRooms([]); })
      .finally(() => { if (live) setRoomsLoading(false); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item, ci, co, stay]);

  const chosen = rooms.filter((r) => (pick[r.id]?.qty || 0) > 0).map((r) => ({ r, qty: pick[r.id].qty, price: pick[r.id].price === '' ? r.price : Number(pick[r.id].price) || 0 }));
  const roomsPerNight = chosen.reduce((s, c) => s + c.qty * c.price, 0);
  const useRooms = stay && chosen.length > 0;
  const mainQty = Number(qty) || Number(adults) || 1;
  const mainRate = rate === '' ? sel?.price ?? 0 : Number(rate) || 0;
  const mainTotal = useRooms ? roomsPerNight * Math.max(nights, 0) : mainRate * mainQty;
  const lineAmt = (l: Line) => (Number(l.qty) || 0) * (Number(l.rate) || 0);
  const extrasTotal = lines.reduce((s, l) => s + lineAmt(l), 0);
  const total = Math.max(0, mainTotal + extrasTotal - (Number(discount) || 0));
  const advance = Number(adv.amount) || 0;
  const capacity = useRooms && chosen.every((c) => c.r.max_guests) ? chosen.reduce((s, c) => s + (c.r.max_guests || 0) * c.qty, 0) : null;
  const guests = (Number(adults) || 0) + (Number(children) || 0);

  const byKind = useMemo(() => {
    const m: Record<string, CatalogItem[]> = {};
    for (const c of catalog) (m[c.kind] ||= []).push(c);
    return m;
  }, [catalog]);

  function addLine(kind: string, c?: CatalogItem) {
    setLines((ls) => [...ls, { uid: uidSeq++, kind, label: c?.name || '', unit: c?.unit || '', qty: kind === 'food' ? String(guests || 1) : '1', rate: c ? String(c.price) : '' }]);
  }
  const setLine = (uid: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.uid === uid ? { ...l, ...patch } : l)));
  const setRoom = (r: RoomRow, q: number) => setPick((p) => ({ ...p, [r.id]: { qty: Math.max(0, Math.min(q, r.free ?? r.units)), price: p[r.id]?.price ?? '' } }));

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (useRooms && !nights) { toast('Pick check-in and check-out dates for the rooms.', 'error'); return; }
    setBusy(true);
    try {
      const f = Object.fromEntries(new FormData(e.currentTarget).entries());
      const body = {
        ...f, item: item || undefined, item_type: type, item_title: item ? undefined : title.trim() || undefined, check_in: ci, check_out: co, adults, children, discount,
        unit_price: useRooms ? undefined : rate, quantity: useRooms ? undefined : qty || undefined,
        room_lines: useRooms ? chosen.map((c) => ({ room_id: c.r.id, qty: c.qty, price: pick[c.r.id].price === '' ? undefined : Number(pick[c.r.id].price) })) : undefined,
        extras: lines.filter((l) => l.label.trim()).map((l) => ({ label: l.label, kind: l.kind, unit: l.unit || undefined, qty: Number(l.qty) || 1, rate: Number(l.rate) || 0 })),
        advance: advance > 0 ? { amount: advance, method: adv.method, trx_id: adv.trx_id || undefined, sender: adv.sender || undefined } : undefined,
        confirm: confirmNow,
      };
      const r = await api('/api/erp/bookings', { body });
      if (shot && r.payment_id) {
        const form = new FormData(); form.set('file', shot);
        await api(`/api/erp/payments/${r.payment_id}/proof`, { form }).catch((e) => toast(`Screenshot not saved: ${(e as Error).message}`, 'error'));
      }
      toast(`Booking ${r.invoice_no} created`);
      router.push(`/erp/bookings/${r.id}`);
    } catch (err) { toast((err as Error).message, 'error'); setBusy(false); }
  }

  return (
    <form onSubmit={submit} className="grid gap-5 lg:grid-cols-[1fr_20rem]" data-testid="new-booking">
      <div className="space-y-5">
        <Section icon={<User className="size-5" />} title="Customer" hint="Phone or WhatsApp number is required. Email is optional.">
          <div className="grid gap-3 sm:grid-cols-2">
            <F label="Full name"><input name="name" required minLength={2} className={inputCls} autoComplete="off" /></F>
            <F label="Phone / WhatsApp"><input name="phone" required type="tel" className={inputCls} placeholder="01XXXXXXXXX" /></F>
            <F label="Email (optional)"><input name="email" type="email" className={inputCls} /></F>
            <F label="Address / passport no. (optional)"><input name="address" className={inputCls} /></F>
            <F label="How did the booking come?"><select name="source" defaultValue="phone" className={inputCls}>{SOURCES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></F>
            <F label="Invoice language"><select name="locale" defaultValue="en" className={inputCls}><option value="en">English</option><option value="bn">বাংলা</option></select></F>
          </div>
        </Section>

        <Section icon={<CalendarDays className="size-5" />} title="What is booked" hint="Choose the service, then pick from the list or type anything.">
          <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Service type">
            {TYPES.map((t) => (
              <button key={t.v} type="button" role="tab" aria-selected={type === t.v} onClick={() => { setType(t.v); if (item) { setItem(''); setTitle(''); } setPick({}); }}
                className={cn('rounded-full border px-3.5 py-1.5 text-sm font-semibold transition', type === t.v ? 'border-forest-800 bg-forest-800 text-white' : 'border-ink-100 text-ink-700 hover:border-forest-400')}>{t.l}</button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className={cn('text-sm', item && 'sm:col-span-2')}><span className="mb-1 block font-medium text-ink-700">{TYPES.find((t) => t.v === type)!.l}</span>
              <PackagePicker options={list} item={item} text={title} placeholder={PLACEHOLDER[type]} onChange={(k, v) => { setItem(k); setTitle(v); if (k !== item) setPick({}); }} />
            </div>
            {!item ? <F label="Place (optional)"><input name="destination" maxLength={160} className={inputCls} placeholder="e.g. Cox's Bazar, Nepal" /></F> : null}
            <F label={stay ? 'Check-in' : 'Travel date'}><DateInput value={ci} onChange={(v) => { setCi(v); if (co && v > co) setCo(''); }} className={inputCls} aria-label={stay ? 'Check-in' : 'Travel date'} /></F>
            <F label={stay ? 'Check-out' : 'Return date'}><DateInput value={co} min={ci || undefined} onChange={setCo} className={inputCls} aria-label={stay ? 'Check-out' : 'Return date'} quick={ci ? [{ label: 'Same day (day trip)', value: ci }] : undefined} /></F>
            <F label="Adults"><input type="number" min={1} value={adults} onChange={(e) => setAdults(e.target.value)} className={inputCls} /></F>
            <F label="Children"><input type="number" min={0} value={children} onChange={(e) => setChildren(e.target.value)} className={inputCls} /></F>
          </div>
          {dayTrip ? <p className="mt-2 text-sm font-semibold text-forest-800" data-testid="day-trip">Day-long trip{stay ? rooms.some((r) => r.day_rate) ? ' · day rates applied where a room has one' : ' · charged as one night (no day rate set)' : ''}</p> : nights ? <p className="mt-2 text-sm font-semibold text-forest-800">{nights} night{nights > 1 ? 's' : ''} · {nights + 1} day{nights ? 's' : ''}</p> : null}
        </Section>

        {stay && item ? (
          <Section icon={<BedDouble className="size-5" />} title="Rooms" hint={nights ? 'Free units are for the chosen dates. Change a price only for this booking.' : 'Pick the dates to see what is free.'}
            aside={roomsLoading ? <Loader2 className="size-4 animate-spin text-ink-400" /> : null}>
            {rooms.length ? (
              <ul className="divide-y divide-ink-100 rounded-lg border border-ink-100" data-testid="erp-rooms">
                {rooms.map((r) => {
                  const q = pick[r.id]?.qty || 0;
                  const max = r.free ?? r.units;
                  return (
                    <li key={r.id} className={cn('grid items-center gap-3 p-3 sm:grid-cols-[1fr_7rem_8rem]', q && 'bg-forest-50/60')}>
                      <div className="min-w-0">
                        <p className="font-semibold text-ink-900">{r.name}{!r.active ? <span className="ml-2 rounded bg-ink-100 px-1.5 text-[11px] font-normal text-ink-500">hidden on site</span> : null}</p>
                        <p className="text-xs text-ink-500">{r.units} unit{r.units > 1 ? 's' : ''}{r.max_guests ? ` · up to ${r.max_guests} guests` : ''}{r.free !== null ? <> · <b className={r.free ? 'text-forest-700' : 'text-ember-700'}>{r.free} free</b></> : null}</p>
                      </div>
                      <input aria-label={`${dayTrip ? 'Price for the day' : 'Price per night'} ${r.name}`} inputMode="decimal" placeholder={String(r.price)} value={pick[r.id]?.price ?? ''} onChange={(e) => setPick((p) => ({ ...p, [r.id]: { qty: p[r.id]?.qty || 0, price: e.target.value } }))} className={cn(inputCls, 'py-1.5 text-right')} />
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" className={btn.ghost} onClick={() => setRoom(r, q - 1)} disabled={!q} aria-label={`Less ${r.name}`}><Minus className="size-4" /></button>
                        <span className="w-8 text-center font-bold" data-testid="erp-room-qty">{q}</span>
                        <button type="button" className={btn.ghost} onClick={() => setRoom(r, q + 1)} disabled={q >= max} aria-label={`More ${r.name}`}><Plus className="size-4" /></button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : !roomsLoading ? <p className="rounded-lg bg-sand-100 p-3 text-sm text-ink-700">No rooms set up for this property. Use the price below, or add rooms in Room availability.</p> : null}
            {useRooms ? <p className="mt-3 text-sm text-ink-700">{chosen.reduce((s, c) => s + c.qty, 0)} room(s) · {tk(roomsPerNight)} per night{nights ? <> × {nights} = <b>{tk(mainTotal)}</b></> : ''}{capacity ? <span className={cn('ml-2', guests > capacity && 'font-semibold text-ember-700')}>· sleeps {capacity}</span> : null}</p> : null}
          </Section>
        ) : null}

        {!useRooms ? (
          <Section icon={<ReceiptText className="size-5" />} title="Price" hint="Rate per person (tour, visa) or per unit. Leave it empty to use the saved price. For a typed package, write the price here.">
            <div className="grid gap-3 sm:grid-cols-3">
              <F label="Rate (৳)"><input inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} placeholder={sel?.price ? String(sel.price) : '0'} className={inputCls} /></F>
              <F label="Quantity"><input type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} placeholder={adults || '1'} className={inputCls} /></F>
              <div className="text-sm"><span className="mb-1 block font-medium text-ink-700">Amount</span><p className="rounded-md bg-sand-100 px-3 py-2 font-bold tabular-nums">{tk(mainTotal)}</p></div>
            </div>
          </Section>
        ) : null}

        <Section icon={<ConciergeBell className="size-5" />} title="Extra services and food" hint="Guide, room cleaning, transport, tickets, meals… Prices come from Services & food and can be changed here."
          aside={(
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btn.secondary} onClick={() => addLine('service')}><ConciergeBell className="size-4" />Service</button>
              <button type="button" className={btn.secondary} onClick={() => addLine('food')}><UtensilsCrossed className="size-4" />Food</button>
            </div>
          )}>
          {lines.length ? (
            <div className="space-y-2" data-testid="extra-lines">
              {lines.map((l) => (
                <div key={l.uid} className="grid items-end gap-2 rounded-lg border border-ink-100 p-2 sm:grid-cols-[8rem_1fr_5rem_7rem_6rem_auto]">
                  <F label="Type"><select value={l.kind} onChange={(e) => setLine(l.uid, { kind: e.target.value })} className={cn(inputCls, 'py-1.5')}>{Object.entries(KIND_LABEL).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></F>
                  <F label="Item">
                    <input list={`cat-${l.kind}`} value={l.label} placeholder="Choose or type" className={cn(inputCls, 'py-1.5')}
                      onChange={(e) => { const c = (byKind[l.kind] || []).find((x) => x.name === e.target.value); setLine(l.uid, c ? { label: c.name, rate: String(c.price), unit: c.unit || '' } : { label: e.target.value }); }} />
                  </F>
                  <F label={l.unit ? `Qty (${l.unit})` : 'Qty'}><input type="number" min={1} value={l.qty} onChange={(e) => setLine(l.uid, { qty: e.target.value })} className={cn(inputCls, 'py-1.5')} /></F>
                  <F label="Price (৳)"><input inputMode="decimal" value={l.rate} onChange={(e) => setLine(l.uid, { rate: e.target.value })} className={cn(inputCls, 'py-1.5')} /></F>
                  <div className="pb-2 text-right text-sm font-bold tabular-nums">{tk(lineAmt(l))}</div>
                  <button type="button" className={btn.ghost} onClick={() => setLines((ls) => ls.filter((x) => x.uid !== l.uid))} aria-label="Remove line"><Trash2 className="size-4" /></button>
                </div>
              ))}
            </div>
          ) : <p className="text-sm text-ink-500">No extras. Press Service or Food to add one.</p>}
          {Object.entries(byKind).map(([k, items]) => <datalist key={k} id={`cat-${k}`}>{items.map((c) => <option key={c.id} value={c.name}>{`${tk(c.price)}${c.unit ? ` / ${c.unit}` : ''}`}</option>)}</datalist>)}
          <F label="Discount (৳)" className="mt-4 max-w-48"><input inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} className={inputCls} /></F>
        </Section>

        <Section icon={<Wallet className="size-5" />} title="Advance payment" hint={canVerify ? 'Recorded as received now.' : 'Recorded for accounts to verify.'}>
          <div className="grid gap-3 sm:grid-cols-2">
            <F label="Advance received (৳)"><input inputMode="decimal" value={adv.amount} onChange={(e) => setAdv({ ...adv, amount: e.target.value })} placeholder="0" className={inputCls} /></F>
            <div className="text-sm"><span className="mb-1 block font-medium text-ink-700">Paid by</span>
              <div className="flex flex-wrap gap-1.5">{METHODS.map(([v, l]) => (
                <button key={v} type="button" onClick={() => setAdv({ ...adv, method: v })} aria-pressed={adv.method === v}
                  className={cn('rounded-md border px-2.5 py-1.5 text-xs font-semibold', adv.method === v ? 'border-forest-800 bg-forest-800 text-white' : 'border-ink-100 hover:border-forest-400')}>{l}</button>
              ))}</div>
            </div>
            {adv.method !== 'cash' ? (
              <>
                <F label="Transaction ID (optional)"><input value={adv.trx_id} onChange={(e) => setAdv({ ...adv, trx_id: e.target.value })} className={cn(inputCls, 'font-mono')} /></F>
                <F label="Sender number / account (optional)"><input value={adv.sender} onChange={(e) => setAdv({ ...adv, sender: e.target.value })} className={inputCls} /></F>
                <ShotInput file={shot} onFile={setShot} />
              </>
            ) : null}
          </div>
        </Section>

        <Section icon={<Users className="size-5" />} title="Team" hint={`Entered by ${me.name}. This is saved on the booking and the office copy of the invoice.`}>
          <div className="grid gap-3 sm:grid-cols-2">
            <F label="Received by"><select name="received_by" defaultValue={me.id} className={inputCls}>{staff.map((s) => <option key={s.id} value={s.id}>{staffLabel(s)}</option>)}</select></F>
            <F label="Handled by"><select name="assigned_to" defaultValue={me.id} className={inputCls}><option value="">Not set</option>{staff.filter((s) => canAssign || s.id === me.id).map((s) => <option key={s.id} value={s.id}>{staffLabel(s)}</option>)}</select></F>
            <F label="Note (office only)" className="sm:col-span-2"><textarea name="note" rows={2} className={inputCls} placeholder="Special requests, pickup point, who to call…" /></F>
            <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={confirmNow} onChange={(e) => setConfirmNow(e.target.checked)} className="size-4" />Confirm the booking now{stay ? ' (rooms are reserved and written to the partner sheet)' : ''}</label>
          </div>
        </Section>
      </div>

      {/* Summary */}
      <aside className="lg:sticky lg:top-4 lg:self-start">
        <div className="rounded-xl border border-ink-100 bg-white p-4 shadow-sm" data-testid="new-booking-summary">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-500">Summary</h2>
          <dl className="space-y-1.5 text-sm">
            <div className="flex justify-between gap-2"><dt className="text-ink-600">{useRooms ? 'Rooms' : 'Package'}</dt><dd className="tabular-nums">{tk(mainTotal)}</dd></div>
            {useRooms ? chosen.map((c) => <div key={c.r.id} className="flex justify-between gap-2 pl-3 text-xs text-ink-500"><dt className="truncate">{c.r.name} × {c.qty}</dt><dd className="tabular-nums">{tk(c.qty * c.price * nights)}</dd></div>) : null}
            {lines.filter((l) => l.label).map((l) => <div key={l.uid} className="flex justify-between gap-2"><dt className="truncate text-ink-600">{l.label} × {l.qty || 1}</dt><dd className="tabular-nums">{tk(lineAmt(l))}</dd></div>)}
            {Number(discount) ? <div className="flex justify-between gap-2 text-ember-700"><dt>Discount</dt><dd className="tabular-nums">−{tk(Number(discount))}</dd></div> : null}
            <div className="flex justify-between gap-2 border-t border-ink-100 pt-2 text-base font-bold"><dt>Total</dt><dd className="tabular-nums" data-testid="new-booking-total">{tk(total)}</dd></div>
            <div className="flex justify-between gap-2 text-forest-800"><dt>Advance</dt><dd className="tabular-nums">{tk(advance)}</dd></div>
            <div className="flex justify-between gap-2 rounded-md bg-forest-900 px-2 py-1.5 font-bold text-white"><dt>Due</dt><dd className="tabular-nums">{tk(Math.max(0, total - advance))}</dd></div>
          </dl>
          <button className={cn(btn.primary, 'mt-4 w-full justify-center')} disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}Create booking & invoice</button>
          <p className="mt-2 text-xs text-ink-500">An invoice number is created automatically. Print or download the invoice from the booking page.</p>
        </div>
      </aside>
    </form>
  );
}
