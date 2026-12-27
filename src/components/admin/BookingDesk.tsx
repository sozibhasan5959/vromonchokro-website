'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Check, DoorClosed, DoorOpen, ExternalLink, FileCheck2, Loader2, Undo2, UserCheck, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { ApiError, useAdmin } from './AdminProvider';
import { btn, inputCls } from './ui';

type Staff = { id: number; name: string; role?: string; job_title?: string | null };
const tk = (n: unknown) => `৳${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

/** Runs a change; when the server answers "are you sure?" it asks and sends the same change again with that answer. */
export function useConfirmAct() {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [busy, setBusy] = useState('');
  async function run(key: string, path: string, init: { method?: string; body: Record<string, unknown> }, msg: string | ((r: Record<string, any>) => string)): Promise<Record<string, any> | null> {
    setBusy(key);
    try {
      let body = init.body;
      for (let i = 0; i < 4; i++) {
        try {
          const r = await api(path, { method: init.method || 'POST', body });
          toast(typeof msg === 'string' ? msg : msg(r)); router.refresh();
          return r;
        } catch (e) {
          const ask = e instanceof ApiError && e.status === 409 ? e.details?.confirm : undefined;
          if (!ask || body[ask]) throw e;
          if (!confirm((e as Error).message)) return null;
          body = { ...body, [ask]: true };
        }
      }
    } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(''); }
    return null;
  }
  return { busy, run };
}

/** "Who does this" picker: bookings, check-outs and enquiries, in lists and on the detail pages. */
export function AssignPicker({ path, field = 'assigned_to', value, users, label = 'Assign to', empty = 'Not assigned', wide, id, disabled, takeAs }: {
  path: string; field?: string; value: number | null; users: Staff[]; label?: string; empty?: string; wide?: boolean; id?: string; disabled?: boolean; /** My own id: people who cannot give work to others may still take a free one. */ takeAs?: number;
}) {
  const { busy, run } = useConfirmAct();
  if (disabled && !value && takeAs) return <button type="button" id={id} disabled={!!busy} data-testid="take-it" className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-sm font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-60" onClick={() => run('a', path, { method: 'PATCH', body: { [field]: takeAs } }, 'It is yours now')}>Take it</button>;
  return (
    <select id={id} aria-label={id ? undefined : label} disabled={!!busy || disabled} value={value ?? ''} data-testid={field === 'assigned_to' ? 'assign-select' : 'checkout-select'}
      onChange={(e) => { const u = users.find((x) => String(x.id) === e.target.value); void run('a', path, { method: 'PATCH', body: { [field]: e.target.value || null } }, u ? `Given to ${u.name}. They are notified.` : 'Not assigned any more'); }}
      className={cn(inputCls, !wide && 'w-40 py-1 text-sm', !value && field === 'assigned_to' && 'border-amber-300 bg-amber-50')}>
      <option value="">{empty}</option>
      {users.map((u) => <option key={u.id} value={u.id}>{u.name}{wide && u.job_title ? ` · ${u.job_title}` : ''}</option>)}
    </select>
  );
}

export type StayState = { id: number; status: string; checked_in_at: string | null; checked_out_at: string | null };

/** Check-in and check-out. Pressed by reservations, admins or the person the booking was given to. */
export function StayButtons({ b, canUndo, small }: { b: StayState; canUndo?: boolean; small?: boolean }) {
  const { busy, run } = useConfirmAct();
  const go = (action: 'check_in' | 'check_out' | 'undo', msg: string | ((r: Record<string, any>) => string)) => run(action, `/api/erp/bookings/${b.id}/stay`, { body: { action } }, msg);
  const cls = cn('inline-flex items-center justify-center gap-2 rounded-lg font-bold text-white transition disabled:opacity-60', small ? 'px-3 py-1.5 text-sm' : 'px-5 py-3 text-base');
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {b.status === 'confirmed' && !b.checked_in_at ? (
        <button type="button" disabled={!!busy} data-testid="check-in" className={cn(cls, 'bg-forest-800 hover:bg-forest-900')} onClick={() => go('check_in', 'Guest checked in')}>{busy === 'check_in' ? <Loader2 className="size-4 animate-spin" /> : <DoorOpen className="size-4" />}Check in</button>
      ) : null}
      {b.status === 'confirmed' && b.checked_in_at && !b.checked_out_at ? (
        <button type="button" disabled={!!busy} data-testid="check-out" className={cn(cls, 'bg-ember-600 hover:bg-ember-700')}
          onClick={() => { if (confirm('Check this guest out? The booking is finished and, when nothing is due, the guest gets the invoice.')) void go('check_out', (r) => (r.released ? `Checked out. The guest can see the invoice now${r.mailed ? ' and got it by e-mail' : ''}.` : 'Checked out. The invoice follows when the rest is paid.')); }}>{busy === 'check_out' ? <Loader2 className="size-4 animate-spin" /> : <DoorClosed className="size-4" />}Check out</button>
      ) : null}
      {canUndo && b.checked_in_at ? <button type="button" disabled={!!busy} className={btn.ghost} title={b.checked_out_at ? 'Undo check-out' : 'Undo check-in'} aria-label={b.checked_out_at ? 'Undo check-out' : 'Undo check-in'} data-testid="stay-undo" onClick={() => { if (confirm(b.checked_out_at ? 'Undo the check-out?' : 'Undo the check-in?')) void go('undo', 'Undone'); }}><Undo2 className="size-4" /></button> : null}
    </span>
  );
}

/** Top strip of a booking: who handles it, check-in / check-out, and the invoice for the guest. */
export function BookingDesk({ b, staff, canEdit, canRelease, canAssign, total, due, waiting, me }: {
  me: number;
  b: StayState & { assigned_to: number | null; checkout_staff: number | null; in_by: string | null; out_by: string | null; invoice_released_at: string | null; released_by: string | null; invoice_mailed_at: string | null; email: string | null; in_at: string; out_at: string; released_at: string };
  staff: Staff[]; canEdit: boolean; canRelease: boolean; canAssign: boolean; total: number; due: number; waiting: number;
}) {
  const { busy, run } = useConfirmAct();
  const path = `/api/erp/bookings/${b.id}`;
  const paid = total > 0 && due <= 0;
  const visible = !!b.invoice_released_at && paid;
  const cell = 'min-w-0 p-4 sm:p-5';
  const head = 'mb-2.5 flex items-center gap-2 text-sm font-semibold text-forest-950';
  return (
    <section className="mb-6 grid divide-y divide-ink-100 rounded-xl border border-ink-100 bg-white lg:grid-cols-3 lg:divide-x lg:divide-y-0" data-testid="booking-desk">
      <div className={cell}>
        <h2 className={head}><UserCheck className="size-4 text-forest-700" />Team</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
          <div><label htmlFor="bk-assigned" className="mb-1 block text-xs text-ink-500">Booking given to</label><AssignPicker id="bk-assigned" wide path={path} value={b.assigned_to} users={staff} disabled={!canAssign} takeAs={me} /></div>
          <div><label htmlFor="bk-checkout-staff" className="mb-1 block text-xs text-ink-500">Check-out done by</label><AssignPicker id="bk-checkout-staff" wide path={path} field="checkout_staff" value={b.checkout_staff} users={staff} empty="Same person as the booking" disabled={!canAssign} /></div>
        </div>
      </div>
      <div className={cell}>
        <h2 className={head}><DoorOpen className="size-4 text-forest-700" />Check-in and check-out</h2>
        <ul className="mb-3 space-y-1 text-sm">
          <li data-testid="stay-in" className={b.checked_in_at ? 'text-ink-900' : 'text-ink-500'}>{b.checked_in_at ? <>Checked in <b>{b.in_at}</b>{b.in_by ? ` by ${b.in_by}` : ''}</> : b.status === 'pending' ? 'Confirm the booking first, then check the guest in.' : b.status === 'confirmed' ? 'Not checked in yet.' : 'No check-in recorded.'}</li>
          {b.checked_out_at ? <li data-testid="stay-out">Checked out <b>{b.out_at}</b>{b.out_by ? ` by ${b.out_by}` : ''}</li> : null}
        </ul>
        <StayButtons b={b} canUndo={canEdit} />
      </div>
      <div className={cell}>
        <h2 className={head}><FileCheck2 className="size-4 text-forest-700" />Invoice for the guest</h2>
        {visible ? (
          <>
            <p className="text-sm text-forest-800" data-testid="invoice-shown">The guest sees the invoice since <b>{b.released_at}</b>{b.released_by ? ` (${b.released_by})` : ''}.{b.invoice_mailed_at ? ` E-mailed to ${b.email}.` : ''}</p>
            {canRelease ? <button type="button" disabled={!!busy} className={cn(btn.secondary, 'mt-3')} data-testid="hide-invoice" onClick={() => run('hide', `${path}/release`, { body: { show: false } }, 'Hidden from the guest')}>Hide it again</button> : null}
          </>
        ) : (
          <>
            <p className="mb-3 text-sm text-ink-700" data-testid="invoice-hidden">{paid ? 'Fully paid. The guest sees "payment successful" but no invoice yet.' : total <= 0 ? 'Set the price first.' : `${tk(due)} still due${waiting ? `, ${waiting} payment${waiting > 1 ? 's' : ''} to verify` : ''}. The guest cannot download an invoice.`}</p>
            {canRelease ? <button type="button" disabled={!!busy || !paid || b.status === 'cancelled'} data-testid="show-invoice" className="inline-flex items-center justify-center gap-2 rounded-lg bg-forest-800 px-5 py-3 font-bold text-white transition hover:bg-forest-900 disabled:bg-ink-100 disabled:text-ink-500"
              onClick={() => run('show', `${path}/release`, { body: { show: true } }, (r) => (r.mailError ? `The guest sees the invoice, but the e-mail failed: ${r.mailError}` : `The guest can see the invoice now${r.mailed ? ' and got it by e-mail' : ''}`))}>{busy === 'show' ? <Loader2 className="size-4 animate-spin" /> : <FileCheck2 className="size-4" />}Show invoice to customer</button> : null}
          </>
        )}
      </div>
    </section>
  );
}

/** Smallest first payment for this one booking. */
export function MinPaySelect({ id, value, auto, canEdit }: { id: number; value: number | null; auto: number; canEdit: boolean }) {
  const { busy, run } = useConfirmAct();
  const opts = [0, 30, 50, 100];
  if (value !== null && !opts.includes(value)) opts.push(value);
  return (
    <label className="mt-4 block border-t border-ink-100 pt-4 text-sm">Smallest first payment
      <select value={value === null ? '' : String(value)} disabled={!!busy || !canEdit} data-testid="min-pay" onChange={(e) => run('m', `/api/erp/bookings/${id}`, { method: 'PATCH', body: { min_pay_percent: e.target.value } }, 'Saved')} className={`${inputCls} mt-1`}>
        <option value="">Automatic ({auto === 100 ? 'full payment' : auto ? `at least ${auto}%` : 'any amount'})</option>
        {opts.map((o) => <option key={o} value={o}>{o === 0 ? 'Any amount' : o === 100 ? 'Full payment (tickets)' : `At least ${o}%`}</option>)}
      </select>
    </label>
  );
}

/** Compare the guest's screenshot with the money that arrived, then verify the amount really received. */
export function VerifyPayment({ p, staff, me }: { p: Record<string, any>; staff: Staff[]; me: number }) {
  const { busy, run } = useConfirmAct();
  const guest = p.submitted_by === 'customer';
  const claimed = Number(p.amount);
  const [open, setOpen] = useState(false);
  const [got, setGot] = useState(guest ? '' : String(claimed));
  const [by, setBy] = useState(String(me));
  const [img, setImg] = useState(true);
  const amount = Number(got) || 0;
  const differs = amount > 0 && amount !== claimed;
  const proof = p.proof_doc_id ? `/api/erp/bookings/${p.booking_id}/documents/${p.proof_doc_id}` : null;
  const send = async (action: 'verify' | 'reject') => {
    const r = await run(action, `/api/erp/payments/${p.id}`, { method: 'PATCH', body: { action, confirmed_by: by, ...(action === 'verify' ? { received: got } : {}) } }, action === 'verify' ? `${tk(amount)} verified` : 'Payment rejected');
    if (r) setOpen(false);
  };
  return (
    <>
      <button type="button" className="inline-flex items-center gap-1 rounded-md bg-forest-800 px-2.5 py-1 text-xs font-semibold text-white" onClick={() => setOpen(true)} data-testid="check-payment"><Check className="size-3.5" />Check &amp; verify</button>
      {open ? (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-forest-950/50 p-4 text-left" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) setOpen(false); }}>
          <form role="dialog" aria-modal="true" aria-label="Verify payment" data-testid="verify-dialog" className="w-full max-w-lg rounded-2xl bg-white shadow-2xl"
            onKeyDown={(e) => { if (e.key === 'Escape' && !busy) setOpen(false); }} onSubmit={(e) => { e.preventDefault(); if (amount > 0) void send('verify'); }}>
            <div className="flex items-center justify-between border-b border-ink-100 px-5 py-3.5"><h3 className="font-bold text-forest-950">Is this money in our account?</h3><button type="button" className={btn.ghost} onClick={() => setOpen(false)} aria-label="Close"><X className="size-4" /></button></div>
            <div className="grid gap-4 p-5 sm:grid-cols-[1fr_180px]">
              <dl className="grid content-start gap-x-3 gap-y-1.5 text-sm [grid-template-columns:auto_1fr]">
                <dt className="text-ink-500">{guest ? 'Customer wrote' : 'Recorded'}</dt><dd className="font-bold tabular-nums">{tk(claimed)}</dd>
                <dt className="text-ink-500">Method</dt><dd className="capitalize">{p.method}</dd>
                <dt className="text-ink-500">TrxID</dt><dd className="select-all break-all font-mono">{p.trx_id || '–'}</dd>
                <dt className="text-ink-500">Sent from</dt><dd className="select-all break-all">{p.sender || '–'}</dd>
              </dl>
              {proof ? (
                <a href={proof} target="_blank" rel="noopener noreferrer" className="group block overflow-hidden rounded-lg border border-ink-100 bg-sand-100 text-center text-xs font-semibold text-forest-800" data-testid="verify-proof">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {img ? <img src={proof} alt="Payment screenshot" onError={() => setImg(false)} className="max-h-56 w-full object-contain" /> : null}
                  <span className="inline-flex items-center gap-1 py-2">Open screenshot<ExternalLink className="size-3" /></span>
                </a>
              ) : <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">No screenshot was attached.</p>}
              <div className="sm:col-span-2">
                <label htmlFor={`got-${p.id}`} className="block text-sm font-semibold text-ink-900">Amount really received</label>
                <div className="mt-1 flex flex-wrap gap-2">
                  <input id={`got-${p.id}`} autoFocus inputMode="decimal" value={got} onChange={(e) => setGot(e.target.value.replace(/[^\d.]/g, ''))} placeholder="Look at the statement or screenshot" className={cn(inputCls, 'min-w-0 flex-1 text-lg font-bold tabular-nums', differs && 'border-ember-600')} data-testid="received" />
                  {guest && amount !== claimed ? <button type="button" className={btn.secondary} onClick={() => setGot(String(claimed))} data-testid="received-same">Same: {tk(claimed)}</button> : null}
                </div>
                {differs ? <p role="alert" className="mt-2 rounded-md bg-ember-50 px-3 py-2 text-sm font-semibold text-ember-700" data-testid="mismatch">Does not match. Only {tk(amount)} will count as paid, not {tk(claimed)}.</p> : null}
              </div>
              <label className="text-sm sm:col-span-2">Confirmed by<select value={by} onChange={(e) => setBy(e.target.value)} className={`${inputCls} mt-1`}>{staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
            </div>
            <div className="flex flex-wrap justify-between gap-2 border-t border-ink-100 px-5 py-4">
              <button type="button" disabled={!!busy} className={cn(btn.secondary, 'text-ember-700')} onClick={() => { if (confirm('Reject this payment? Do this when the money did not arrive.')) void send('reject'); }}><X className="size-4" />Reject</button>
              <button className={btn.primary} disabled={!!busy || amount <= 0}>{busy === 'verify' ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}Verify{amount > 0 ? ` ${tk(amount)}` : ''}</button>
            </div>
          </form>
        </div>
      ) : null}
    </>
  );
}
