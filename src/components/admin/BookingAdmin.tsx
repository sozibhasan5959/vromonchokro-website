'use client';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Check, Copy, Loader2, MessageCircle, Plus, Printer, RefreshCw, Trash2, Undo2, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { ApiError, useAdmin } from './AdminProvider';
import { btn, inputCls } from './ui';
import { PdfButton } from '@/components/booking/PdfButton';

type Staff = { id: number; name: string; role: string; job_title?: string | null };
const staffLabel = (s: Staff) => `${s.name}${s.job_title ? ` · ${s.job_title}` : ` · ${s.role.replace('_', ' ')}`}`;

function useAct() {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function run(path: string, init: { method?: string; body?: unknown }, msg: string) {
    setBusy(true);
    try { const r = await api(path, init); toast(msg); router.refresh(); return r; }
    catch (e) { toast((e as Error).message, 'error'); return null; }
    finally { setBusy(false); }
  }
  return { busy, run };
}

const STATUS = [
  { v: 'pending', l: 'Pending' }, { v: 'confirmed', l: 'Confirmed' }, { v: 'completed', l: 'Completed' }, { v: 'cancelled', l: 'Cancelled' },
];

export function BookingWorkflow({ id, status, staff, me, assignedTo, receivedBy, confirmedBy, canEdit }: {
  id: number; status: string; staff: Staff[]; me: number; assignedTo: number | null; receivedBy: number | null; confirmedBy: number | null; canEdit: boolean;
}) {
  const { busy, run } = useAct();
  const [confirmer, setConfirmer] = useState(String(confirmedBy || me));
  const path = `/api/erp/bookings/${id}`;
  const select = (label: string, key: string, value: number | null, htmlId: string) => (
    <div>
      <label htmlFor={htmlId} className="mb-1.5 block text-sm font-medium text-ink-700">{label}</label>
      <select id={htmlId} disabled={busy} value={value ?? ''} onChange={(e) => run(path, { method: 'PATCH', body: { [key]: e.target.value || null } }, 'Saved')} className={inputCls}>
        <option value="">Not set</option>
        {staff.map((s) => <option key={s.id} value={s.id}>{staffLabel(s)}</option>)}
      </select>
    </div>
  );
  return (
    <div className="space-y-5">
      <div>
        <p className="mb-2 text-sm font-medium text-ink-700">Booking status</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Booking status">
          {STATUS.map((s) => (
            <button key={s.v} type="button" disabled={busy || !canEdit || s.v === status} aria-pressed={s.v === status}
              onClick={() => {
                const body: Record<string, unknown> = { status: s.v };
                if (s.v === 'confirmed') { if (!confirm('Confirm this booking? Do it only after checking availability and the final price with the guest.')) return; body.confirmed_by = confirmer; }
                if (s.v === 'cancelled') { const r = prompt('Reason for cancelling (shown to staff only):'); if (r === null) return; body.cancelled_reason = r; }
                run(path, { method: 'PATCH', body }, `Marked ${s.l}`);
              }}
              className={cn('rounded-full border px-3 py-1.5 text-sm font-semibold transition disabled:cursor-not-allowed', s.v === status ? 'border-forest-800 bg-forest-800 text-white' : 'border-ink-100 bg-white text-ink-700 hover:border-forest-600 disabled:opacity-50')}>
              {s.l}
            </button>
          ))}
        </div>
        {canEdit ? (
          <div className="mt-3">
            <label htmlFor="bk-confirmer" className="mb-1 block text-xs text-ink-500">Confirmed by (staff)</label>
            <select id="bk-confirmer" value={confirmer} onChange={(e) => { setConfirmer(e.target.value); if (status === 'confirmed') run(path, { method: 'PATCH', body: { confirmed_by: e.target.value } }, 'Saved'); }} className={inputCls}>
              {staff.map((s) => <option key={s.id} value={s.id}>{staffLabel(s)}</option>)}
            </select>
          </div>
        ) : null}
      </div>
      {select('Received by', 'received_by', receivedBy, 'bk-received')}
      {select('Handled by (reservation officer)', 'assigned_to', assignedTo, 'bk-assigned')}
    </div>
  );
}

export function PricingForm({ id, unit, qty, discount, extras, currency, priceConfirmed, canEdit }: {
  id: number; unit: number | null; qty: number; discount: number; extras: { label: string; amount: number }[]; currency: string; priceConfirmed: boolean; canEdit: boolean;
}) {
  const { busy, run } = useAct();
  const [u, setU] = useState(unit === null ? '' : String(unit));
  const [q, setQ] = useState(String(qty));
  const [d, setD] = useState(String(discount || 0));
  const [ex, setEx] = useState(extras.map((e) => ({ label: e.label, amount: String(e.amount) })));
  const total = Math.max(0, (Number(u) || 0) * (Number(q) || 1) + ex.reduce((s, e) => s + (Number(e.amount) || 0), 0) - (Number(d) || 0));
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(`/api/erp/bookings/${id}`, { method: 'PATCH', body: { unit_price: u, quantity: q, discount: d, extras: ex.map((x) => ({ label: x.label, amount: Number(x.amount) || 0 })), price_confirmed: true } }, 'Price saved and confirmed'); }}>
      {!priceConfirmed ? <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">This price is the website estimate. Check it, then save to mark it confirmed.</p> : null}
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">Rate per person / unit ({currency})<input value={u} onChange={(e) => setU(e.target.value)} inputMode="decimal" disabled={!canEdit} className={`${inputCls} mt-1`} /></label>
        <label className="text-sm">Quantity<input value={q} onChange={(e) => setQ(e.target.value)} type="number" min={1} disabled={!canEdit} className={`${inputCls} mt-1`} /></label>
      </div>
      {ex.map((x, i) => (
        <div key={i} className="grid grid-cols-[1fr_7rem_auto] gap-2">
          <input aria-label="Extra item" placeholder="Extra (e.g. Room upgrade, transport)" value={x.label} onChange={(e) => setEx(ex.map((y, j) => (j === i ? { ...y, label: e.target.value } : y)))} disabled={!canEdit} className={inputCls} />
          <input aria-label="Extra amount" placeholder="Amount" inputMode="decimal" value={x.amount} onChange={(e) => setEx(ex.map((y, j) => (j === i ? { ...y, amount: e.target.value } : y)))} disabled={!canEdit} className={inputCls} />
          <button type="button" className={btn.ghost} disabled={!canEdit} onClick={() => setEx(ex.filter((_, j) => j !== i))} aria-label="Remove line"><Trash2 className="size-4" /></button>
        </div>
      ))}
      {canEdit ? <button type="button" className="inline-flex items-center gap-1 text-sm font-semibold text-forest-800" onClick={() => setEx([...ex, { label: '', amount: '' }])}><Plus className="size-4" />Add extra line</button> : null}
      <label className="block text-sm">Discount ({currency})<input value={d} onChange={(e) => setD(e.target.value)} inputMode="decimal" disabled={!canEdit} className={`${inputCls} mt-1`} /></label>
      <div className="flex items-center justify-between rounded-md bg-sand-100 px-3 py-2"><span className="text-sm font-semibold">Total</span><span className="font-bold tabular-nums">{total.toLocaleString('en-IN')} {currency}</span></div>
      {canEdit ? <button className={btn.primary} disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}Save price</button> : null}
    </form>
  );
}

export function DetailsForm({ id, b, canEdit }: { id: number; b: Record<string, any>; canEdit: boolean }) {
  const { busy, run } = useAct();
  const [open, setOpen] = useState(false);
  if (!canEdit) return null;
  if (!open) return <button type="button" className={btn.secondary} onClick={() => setOpen(true)}>Edit guest & trip details</button>;
  const fields: [string, string, string?][] = [['name', 'Name'], ['phone', 'Phone'], ['email', 'Email'], ['address', 'Address'], ['item_title', 'Package / item name'], ['destination', 'Destination / location'],
    ['check_in', 'Check-in / travel date', 'date'], ['check_out', 'Check-out / return', 'date'], ['adults', 'Adults', 'number'], ['children', 'Children', 'number'], ['rooms', 'Rooms', 'number']];
  return (
    <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={async (e) => {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(e.currentTarget).entries());
      if (await run(`/api/erp/bookings/${id}`, { method: 'PATCH', body }, 'Details saved')) setOpen(false);
    }}>
      {fields.map(([k, l, type]) => (
        <label key={k} className="text-sm">{l}<input name={k} type={type || 'text'} defaultValue={b[k] ?? ''} className={`${inputCls} mt-1`} /></label>
      ))}
      <div className="flex gap-2 sm:col-span-2">
        <button className={btn.primary} disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : null}Save details</button>
        <button type="button" className={btn.secondary} onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}

const METHODS = [['cash', 'Cash'], ['bkash', 'bKash'], ['nagad', 'Nagad'], ['rocket', 'Rocket'], ['bank', 'Bank transfer'], ['card', 'Card (POS)'], ['other', 'Other']];

export function PaymentForm({ id, staff, me, canVerify, due }: { id: number; staff: Staff[]; me: number; canVerify: boolean; due: number }) {
  const { busy, run } = useAct();
  const [verified, setVerified] = useState(canVerify);
  return (
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const body = { ...Object.fromEntries(new FormData(form).entries()), verified };
      if (await run(`/api/erp/bookings/${id}/payments`, { body }, 'Payment recorded')) form.reset();
    }}>
      <label className="text-sm">Amount<input name="amount" inputMode="decimal" required defaultValue={due > 0 ? String(due) : ''} className={`${inputCls} mt-1`} /></label>
      <label className="text-sm">Method<select name="method" className={`${inputCls} mt-1`}>{METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      <label className="text-sm">Transaction ID / receipt no.<input name="trx_id" className={`${inputCls} mt-1`} /></label>
      <label className="text-sm">Sender number / account<input name="sender" className={`${inputCls} mt-1`} /></label>
      <label className="text-sm sm:col-span-2">Note<input name="note" className={`${inputCls} mt-1`} /></label>
      {canVerify ? (
        <>
          <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={verified} onChange={(e) => setVerified(e.target.checked)} className="size-4 accent-forest-700" />Money received and checked (verified)</label>
          {verified ? (
            <label className="text-sm">Payment confirmed by<select name="confirmed_by" defaultValue={me} className={`${inputCls} mt-1`}>{staff.map((s) => <option key={s.id} value={s.id}>{staffLabel(s)}</option>)}</select></label>
          ) : <span />}
        </>
      ) : <p className="text-xs text-ink-500 sm:col-span-2">Saved as pending. Accounts will verify it.</p>}
      <div className="sm:col-span-2"><button className={btn.primary} disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}Record payment</button></div>
    </form>
  );
}

export function PaymentActions({ p, staff, me, canVerify }: { p: Record<string, any>; staff: Staff[]; me: number; canVerify: boolean }) {
  const { busy, run } = useAct();
  const [by, setBy] = useState(String(me));
  if (!canVerify) return null;
  const act = (action: string, msg: string, extra: Record<string, unknown> = {}) => run(`/api/erp/payments/${p.id}`, { method: 'PATCH', body: { action, confirmed_by: by, ...extra } }, msg);
  const online = !!p.gateway_ref;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {p.status === 'pending' || (!online && ['failed', 'initiated'].includes(p.status)) ? (
        <>
          <select aria-label="Confirmed by" value={by} onChange={(e) => setBy(e.target.value)} className={`${inputCls} w-36 py-1 text-xs`}>{staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          <button type="button" disabled={busy} className="inline-flex items-center gap-1 rounded-md bg-forest-800 px-2.5 py-1 text-xs font-semibold text-white" onClick={() => act('verify', 'Payment verified')}><Check className="size-3.5" />Verify</button>
          <button type="button" disabled={busy} className="inline-flex items-center gap-1 rounded-md border border-ink-100 px-2.5 py-1 text-xs font-semibold" onClick={() => { if (confirm('Reject this payment? Do this when the money did not arrive.')) act('reject', 'Payment rejected'); }}><X className="size-3.5" />Reject</button>
        </>
      ) : null}
      {online && ['initiated', 'failed', 'pending'].includes(p.status) ? (
        <button type="button" disabled={busy} className="inline-flex items-center gap-1 rounded-md border border-ink-100 px-2.5 py-1 text-xs font-semibold" onClick={() => act('recheck', 'Checked with the gateway')}><RefreshCw className="size-3.5" />Re-check gateway</button>
      ) : null}
      {p.status === 'verified' ? (
        <button type="button" disabled={busy} className="inline-flex items-center gap-1 rounded-md border border-ink-100 px-2.5 py-1 text-xs font-semibold text-ink-700" onClick={() => { if (confirm('Mark this payment as refunded to the guest?')) act('refund', 'Marked refunded'); }}><Undo2 className="size-3.5" />Refund</button>
      ) : null}
    </div>
  );
}

export function BookingNoteForm({ id }: { id: number }) {
  const { busy, run } = useAct();
  const [note, setNote] = useState('');
  return (
    <form className="space-y-2" onSubmit={async (e) => { e.preventDefault(); if (note.trim() && (await run(`/api/erp/bookings/${id}/notes`, { body: { note } }, 'Note added'))) setNote(''); }}>
      <label htmlFor="bnote" className="sr-only">Internal note</label>
      <textarea id="bnote" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Internal note (only staff see this)" className={inputCls} />
      <button className={btn.primary} disabled={busy || !note.trim()}>Add note</button>
    </form>
  );
}

export function InternalNote({ id, value, canEdit }: { id: number; value: string; canEdit: boolean }) {
  const { busy, run } = useAct();
  const [v, setV] = useState(value);
  return (
    <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); run(`/api/erp/bookings/${id}`, { method: 'PATCH', body: { internal_note: v } }, 'Saved'); }}>
      <label htmlFor="bk-internal" className="text-sm font-medium text-ink-700">Note printed on the office copy</label>
      <textarea id="bk-internal" rows={2} value={v} onChange={(e) => setV(e.target.value)} disabled={!canEdit} className={inputCls} />
      {canEdit ? <button className={btn.secondary} disabled={busy}>Save</button> : null}
    </form>
  );
}

export function TripPlanForm({ id, value }: { id: number; value: string }) {
  const { busy, run } = useAct();
  const [v, setV] = useState(value);
  return (
    <form className="space-y-2" data-testid="trip-plan" onSubmit={(e) => { e.preventDefault(); run(`/api/erp/bookings/${id}`, { method: 'PATCH', body: { trip_plan: v } }, 'Trip plan saved. It is on the guest invoice and PDF now.'); }}>
      <label htmlFor="bk-trip-plan" className="text-sm font-medium text-ink-700">What the guest needs to know</label>
      <textarea id="bk-trip-plan" rows={5} value={v} onChange={(e) => setV(e.target.value)} maxLength={4000} className={inputCls}
        placeholder={'Pickup: Sayedabad bus counter, 9:30 PM, 12 Jan\nShip: MV Example, cabin 204\nHotel: Sea Pearl, check-in 12 PM\nGuide: Rahim, 01XXXXXXXXX'} />
      <p className="text-xs text-ink-500">One item per line. The guest sees this on the &ldquo;Full trip details&rdquo; page of the invoice and in the PDF.</p>
      <button className={btn.primary} disabled={busy}>Save trip plan</button>
    </form>
  );
}

export function ShareLink({ url, phone, text }: { url: string; phone: string; text: string }) {
  const { toast } = useAdmin();
  const d = phone.replace(/\D/g, '');
  const wa = d.startsWith('880') ? d : d.startsWith('0') ? `88${d}` : d;
  return (
    <div className="space-y-2">
      <input readOnly value={url} aria-label="Customer booking link" className={`${inputCls} font-mono text-xs`} onFocus={(e) => e.currentTarget.select()} />
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btn.secondary} onClick={async () => { await navigator.clipboard.writeText(url).catch(() => {}); toast('Link copied'); }}><Copy className="size-4" />Copy link</button>
        <a className={btn.secondary} target="_blank" rel="noopener noreferrer" href={`https://wa.me/${wa}?text=${encodeURIComponent(`${text}\n${url}`)}`}><MessageCircle className="size-4" />Send on WhatsApp</a>
      </div>
    </div>
  );
}

export function InvoiceToolbar({ templates, papers, value, bookingId, invoiceNo, hasTrip, canEdit }: {
  templates: readonly { v: string; l: string }[]; papers: readonly { v: string; l: string }[];
  value: { template: string; paper: string; copies: string; lang: string; trip: string }; bookingId: number; invoiceNo: string; hasTrip: boolean; canEdit: boolean;
}) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const { busy, run } = useAct();
  const set = (k: string, v: string) => { const q = new URLSearchParams(sp.toString()); q.set(k, v); router.replace(`${path}?${q.toString()}`); };
  const sel = (label: string, k: keyof typeof value, opts: readonly { v: string; l: string }[]) => (
    <label className="text-xs font-medium text-ink-500">{label}
      <select value={value[k]} onChange={(e) => set(k, e.target.value)} className={`${inputCls} mt-1 block w-auto min-w-40 py-1.5 text-sm`}>{opts.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select>
    </label>
  );
  return (
    <div className="no-print mb-6 flex flex-wrap items-end gap-3 rounded-xl border border-ink-100 bg-white p-4">
      {sel('Template', 'template', templates)}
      {sel('Paper size', 'paper', papers)}
      {sel('Copies', 'copies', [{ v: 'both', l: 'Customer + office copy' }, { v: 'customer', l: 'Customer copy only' }, { v: 'office', l: 'Office copy only' }])}
      {sel('Language', 'lang', [{ v: 'en', l: 'English' }, { v: 'bn', l: 'বাংলা' }])}
      {hasTrip && value.copies !== 'office' ? sel('Trip details page', 'trip', [{ v: '1', l: 'Include full trip details' }, { v: '0', l: 'Invoice only' }]) : null}
      <button type="button" onClick={() => window.print()} className={btn.primary}><Printer className="size-4" />Print</button>
      <PdfButton label="Download PDF" busyLabel="Making PDF…" fileName={`${invoiceNo}${value.copies === 'office' ? '-office' : ''}.pdf`} className={btn.secondary} />
      {canEdit ? <button type="button" disabled={busy} className={btn.secondary} onClick={() => run(`/api/erp/bookings/${bookingId}`, { method: 'PATCH', body: { invoice_template: value.template } }, 'Template saved for this booking (customer page uses it too)')}>Use this template for this booking</button> : null}
      <p className="w-full text-xs text-ink-500">In the print window choose your printer (or &quot;Save as PDF&quot;), set margins to &quot;None&quot; or &quot;Default&quot; and turn on &quot;Background graphics&quot; for the coloured template. &quot;Download PDF&quot; saves exactly what you see here as a file you can send on WhatsApp or email.</p>
    </div>
  );
}

export function ConvertEnquiry({ id }: { id: number }) {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" disabled={busy} className={btn.primary} onClick={async () => {
      setBusy(true);
      try { const r = await api(`/api/erp/enquiries/${id}/convert`, { body: {} }); router.push(`/erp/bookings/${r.id}`); }
      catch (e) { toast((e as ApiError).message, 'error'); setBusy(false); }
    }}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}Create booking & invoice</button>
  );
}

export function NewBookingForm({ options, staff, me }: { options: { key: string; label: string; group: string; price: number | null }[]; staff: Staff[]; me: number }) {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [item, setItem] = useState('');
  const groups = Array.from(new Set(options.map((o) => o.group)));
  const sel = options.find((o) => o.key === item);
  return (
    <form className="grid gap-4 md:grid-cols-2" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      try {
        const body = { ...Object.fromEntries(new FormData(e.currentTarget).entries()), item: item || undefined };
        const r = await api('/api/erp/bookings', { body });
        toast(`Booking ${r.invoice_no} created`);
        router.push(`/erp/bookings/${r.id}`);
      } catch (err) { toast((err as Error).message, 'error'); setBusy(false); }
    }}>
      <label className="text-sm md:col-span-2">Package<select value={item} onChange={(e) => setItem(e.target.value)} className={`${inputCls} mt-1`}>
        <option value="">Custom trip / other destination</option>
        {groups.map((g) => <optgroup key={g} label={g}>{options.filter((o) => o.group === g).map((o) => <option key={o.key} value={o.key}>{o.label}{o.price ? ` · ৳${o.price.toLocaleString('en-IN')}` : ''}</option>)}</optgroup>)}
      </select></label>
      {!item ? <label className="text-sm md:col-span-2">Destination / trip name<input name="destination" className={`${inputCls} mt-1`} /></label> : null}
      <label className="text-sm">Guest name<input name="name" required className={`${inputCls} mt-1`} /></label>
      <label className="text-sm">Mobile<input name="phone" required type="tel" className={`${inputCls} mt-1`} /></label>
      <label className="text-sm">Email (optional)<input name="email" type="email" className={`${inputCls} mt-1`} /></label>
      <label className="text-sm">Address (optional)<input name="address" className={`${inputCls} mt-1`} /></label>
      <label className="text-sm">Check-in / travel date<input name="check_in" type="date" className={`${inputCls} mt-1`} /></label>
      <label className="text-sm">Check-out / return<input name="check_out" type="date" className={`${inputCls} mt-1`} /></label>
      <div className="grid grid-cols-3 gap-3 md:col-span-2">
        <label className="text-sm">Adults<input name="adults" type="number" min={1} defaultValue={2} className={`${inputCls} mt-1`} /></label>
        <label className="text-sm">Children<input name="children" type="number" min={0} defaultValue={0} className={`${inputCls} mt-1`} /></label>
        <label className="text-sm">Rooms<input name="rooms" type="number" min={1} className={`${inputCls} mt-1`} /></label>
      </div>
      <label className="text-sm">Rate per person / unit (৳)<input name="unit_price" inputMode="decimal" placeholder={sel?.price ? String(sel.price) : 'Leave empty to set later'} className={`${inputCls} mt-1`} /></label>
      <label className="text-sm">Discount (৳)<input name="discount" inputMode="decimal" defaultValue={0} className={`${inputCls} mt-1`} /></label>
      <label className="text-sm">Received by<select name="received_by" defaultValue={me} className={`${inputCls} mt-1`}>{staff.map((s) => <option key={s.id} value={s.id}>{staffLabel(s)}</option>)}</select></label>
      <label className="text-sm">Handled by<select name="assigned_to" defaultValue={me} className={`${inputCls} mt-1`}><option value="">Not set</option>{staff.map((s) => <option key={s.id} value={s.id}>{staffLabel(s)}</option>)}</select></label>
      <label className="text-sm">Source<select name="source" defaultValue="phone" className={`${inputCls} mt-1`}>{[['phone', 'Phone call'], ['whatsapp', 'WhatsApp'], ['facebook', 'Facebook'], ['walk_in', 'Office walk-in'], ['website', 'Website'], ['other', 'Other']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      <label className="text-sm">Invoice language<select name="locale" defaultValue="en" className={`${inputCls} mt-1`}><option value="en">English</option><option value="bn">বাংলা</option></select></label>
      <label className="text-sm md:col-span-2">Note<textarea name="note" rows={2} className={`${inputCls} mt-1`} /></label>
      <div className="md:col-span-2"><button className={btn.primary} disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}Create booking</button></div>
    </form>
  );
}
