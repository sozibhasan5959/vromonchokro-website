'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Check, Copy, KeyRound, Loader2, RefreshCw } from 'lucide-react';
import { ApiError, useAdmin } from './AdminProvider';
import { btn, inputCls } from './ui';

export const ROLES = [
  { v: 'super_admin', l: 'Owner / super admin: everything incl. staff' },
  { v: 'admin', l: 'Manager / admin: bookings, payments, content, settings' },
  { v: 'reservations', l: 'Reservations: bookings, enquiries, prices, confirmations' },
  { v: 'accounts', l: 'Accounts: verify payments, view bookings' },
  { v: 'support', l: 'Customer care: look up bookings, enquiries, messages' },
  { v: 'editor', l: 'Content editor: website content only' },
];

export function NewUserForm() {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <form className="grid gap-3 md:grid-cols-2" onSubmit={async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const f = new FormData(form);
      setBusy(true);
      try {
        await api('/api/erp/users', { body: Object.fromEntries(f.entries()) });
        toast('Staff member added. Share the PIN or password with them in person.'); form.reset(); router.refresh();
      } catch (err) { toast((err as Error).message, 'error'); }
      finally { setBusy(false); }
    }}>
      <label className="text-sm">Name<input name="name" required className={`${inputCls} mt-1`} /></label>
      <label className="text-sm">Role / responsibility<select name="role" defaultValue="reservations" className={`${inputCls} mt-1`}>{ROLES.map((r) => <option key={r.v} value={r.v}>{r.l}</option>)}</select></label>
      <label className="text-sm">Job title (optional)<input name="job_title" placeholder="e.g. Reservation Executive" className={`${inputCls} mt-1`} /></label>
      <label className="text-sm">Phone (optional)<input name="phone" type="tel" className={`${inputCls} mt-1`} /></label>
      <label className="text-sm">ERP PIN (8 to 64 characters)<input name="pin" type="password" autoComplete="new-password" minLength={8} maxLength={64} className={`${inputCls} mt-1`} /><span className="text-xs text-ink-500">Staff sign in at /erp/login with this PIN only. Tell it to them in person.</span></label>
      <div />
      <label className="text-sm">Email (optional with a PIN)<input name="email" type="email" className={`${inputCls} mt-1`} /></label>
      <label className="text-sm">Password (optional with a PIN, 12+ characters)<input name="password" type="password" autoComplete="new-password" className={`${inputCls} mt-1`} /></label>
      <div className="md:col-span-2"><button className={btn.primary} disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : null}Add staff member</button></div>
    </form>
  );
}

export function UserRowControls({ u, self }: { u: { id: number; role: string; is_active: number; locked: number }; self: boolean }) {
  const { api, toast } = useAdmin();
  const router = useRouter();
  async function patch(body: Record<string, unknown>, msg: string) {
    try { await api(`/api/erp/users/${u.id}`, { method: 'PATCH', body }); toast(msg); router.refresh(); }
    catch (e) { toast((e as Error).message, 'error'); }
  }
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <select aria-label="Role" value={u.role} disabled={self} onChange={(e) => patch({ role: e.target.value }, 'Role updated')} className={`${inputCls} w-auto! py-1 text-sm`}>
        {ROLES.map((r) => <option key={r.v} value={r.v}>{r.v.replace('_', ' ')}</option>)}
      </select>
      {!self ? <button type="button" className="text-xs font-semibold text-forest-800 hover:underline" onClick={() => patch({ is_active: !u.is_active }, u.is_active ? 'Deactivated' : 'Activated')}>{u.is_active ? 'Deactivate' : 'Activate'}</button> : null}
      {u.locked ? <button type="button" className="text-xs font-semibold text-forest-800 hover:underline" onClick={() => patch({ unlock: true }, 'Unlocked')}>Unlock</button> : null}
      {!self ? <button type="button" className="text-xs font-semibold text-forest-800 hover:underline" onClick={() => {
        const pin = prompt('New ERP PIN for this staff member (8 to 64 characters). Leave empty to remove their PIN:');
        if (pin !== null) patch({ pin }, pin ? 'PIN set. They have been signed out.' : 'PIN removed');
      }}>Set PIN</button> : null}
      {!self ? <button type="button" className="text-xs font-semibold text-forest-800 hover:underline" onClick={() => {
        const pw = prompt('New password for this user (12+ characters, letters and numbers):');
        if (pw) patch({ password: pw }, 'Password reset. They have been signed out.');
      }}>Reset password</button> : null}
    </div>
  );
}

/** "I don't remember it": only on the super admin's own account page, while signed in. */
function ForgotToggle({ on, set, what }: { on: boolean; set: (v: boolean) => void; what: string }) {
  return on ? (
    <p className="rounded-lg bg-amber-50 px-3 py-2.5 text-sm text-ink-700 ring-1 ring-amber-200">Set a new {what} without the old one. Every other device signed in as you is signed out.{' '}
      <button type="button" onClick={() => set(false)} className="font-semibold text-forest-800 underline">I remember it</button></p>
  ) : <button type="button" onClick={() => set(true)} className="text-sm font-semibold text-forest-800 underline underline-offset-2" data-testid={`forgot-${what}`}>I don&apos;t remember it, let me reset it</button>;
}

export function PasswordForm() {
  const { api, toast } = useAdmin();
  const [forgot, setForgot] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<Record<string, string>>({});
  return (
    <form className="max-w-md space-y-3" onSubmit={async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const f = new FormData(form);
      if (f.get('next') !== f.get('confirm')) { setErr({ confirm: 'Does not match' }); return; }
      setBusy(true);
      try { await api('/api/erp/account/password', { body: { current: f.get('current'), next: f.get('next'), reset: forgot } }); setErr({}); form.reset(); setForgot(false); toast('Password changed. Other devices were signed out.'); }
      catch (x) { setErr((x as ApiError).details || {}); toast((x as Error).message, 'error'); }
      finally { setBusy(false); }
    }}>
      {[...(forgot ? [] : [['current', 'Current password', 'current-password']]), ['next', 'New password (12+ characters, letters and numbers)', 'new-password'], ['confirm', 'Confirm new password', 'new-password']].map(([n, l, ac]) => (
        <label key={n} className="block text-sm">{l}<input name={n} type="password" autoComplete={ac} required aria-invalid={!!err[n] || undefined} className={`${inputCls} mt-1`} />{err[n] ? <span className="text-xs text-ember-700">{err[n]}</span> : null}</label>
      ))}
      <div><ForgotToggle on={forgot} set={setForgot} what="password" /></div>
      <button className={btn.primary} disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : null}{forgot ? 'Set new password' : 'Change password'}</button>
    </form>
  );
}

export function PinForm({ hasPin }: { hasPin: boolean }) {
  const { api, toast } = useAdmin();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<Record<string, string>>({});
  const [active, setActive] = useState(hasPin);
  const [forgot, setForgot] = useState(false);
  const submit = async (form: HTMLFormElement, remove: boolean) => {
    const f = new FormData(form);
    if (!remove && f.get('pin') !== f.get('confirm')) { setErr({ confirm: 'Does not match' }); return; }
    setBusy(true);
    try {
      await api('/api/erp/account/pin', { body: { current: f.get('current'), pin: f.get('pin'), remove, reset: forgot && !remove } });
      setErr({}); form.reset(); setForgot(false); setActive(!remove);
      toast(remove ? 'PIN removed. Sign in with email and password.' : 'PIN saved. You can now sign in to the ERP with it.');
    } catch (x) { setErr((x as ApiError).details || {}); toast((x as Error).message, 'error'); }
    finally { setBusy(false); }
  };
  return (
    <form className="max-w-md space-y-3" onSubmit={(e) => { e.preventDefault(); void submit(e.currentTarget, false); }}>
      <p className="text-sm text-ink-500">
        {active ? 'A PIN is set for your account.' : 'No PIN yet.'} The PIN alone signs you in, so treat it like a password: 8 to 64 characters, ideally letters, numbers and symbols, never a phone number or date of birth. Do not share it in chat or email. Five wrong tries lock PIN sign-in for 15 minutes.
      </p>
      {forgot ? null : <label className="block text-sm">Current password or current PIN<input name="current" type="password" autoComplete="current-password" required aria-invalid={!!err.current || undefined} className={`${inputCls} mt-1`} />{err.current ? <span className="text-xs text-ember-700">{err.current}</span> : null}</label>}
      <label className="block text-sm">New PIN (8 to 64 characters)<input name="pin" type="password" minLength={8} maxLength={64} autoComplete="new-password" required aria-invalid={!!err.pin || undefined} className={`${inputCls} mt-1`} />{err.pin ? <span className="text-xs text-ember-700">{err.pin}</span> : null}</label>
      <label className="block text-sm">Confirm PIN<input name="confirm" type="password" autoComplete="new-password" required aria-invalid={!!err.confirm || undefined} className={`${inputCls} mt-1`} />{err.confirm ? <span className="text-xs text-ember-700">{err.confirm}</span> : null}</label>
      <div><ForgotToggle on={forgot} set={setForgot} what="PIN" /></div>
      <div className="flex flex-wrap gap-2">
        <button className={btn.primary} disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : null}{forgot ? 'Set new PIN' : active ? 'Change PIN' : 'Set PIN'}</button>
        {active && !forgot ? (
          <button type="button" className={btn.secondary} disabled={busy} onClick={(e) => { const form = e.currentTarget.form!; if (!(form.elements.namedItem('current') as HTMLInputElement).value) { setErr({ current: 'Required' }); return; } void submit(form, true); }}>Remove PIN</button>
        ) : null}
      </div>
    </form>
  );
}

/** Letters and digits that cannot be mixed up when read out or written down. */
function makeCode(length: number) {
  const abc = 'abcdefghjkmnpqrstuvwxyz', all = `${abc}23456789`;
  const r = crypto.getRandomValues(new Uint32Array(length));
  return Array.from(r, (x, i) => (i === 0 ? abc[x % abc.length] : i === 1 ? String(2 + (x % 8)) : all[x % all.length])).join('');
}

export type ResetRow = { id: number; user_id: number; name: string; phone: string | null; job_title: string | null; pin_only: number; has_pin: number; note: string | null; via: string; when: string };

/** Requests from staff who forgot their PIN or password. Accepting one means typing the new PIN or password. */
export function ResetRequests({ rows }: { rows: ResetRow[] }) {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [open, setOpen] = useState<number | null>(rows.length === 1 ? rows[0].id : null);
  const [kind, setKind] = useState<'pin' | 'password'>('pin');
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState<{ name: string; kind: 'pin' | 'password'; value: string } | null>(null);
  const [copied, setCopied] = useState(false);
  if (!rows.length && !done) return null;
  async function send(r: ResetRow, body: Record<string, unknown>) {
    setBusy(true); setErr('');
    try {
      await api(`/api/erp/users/requests/${r.id}`, { body });
      if (body.decline) toast('Request closed.'); else setDone({ name: r.name, kind, value });
      setValue(''); setOpen(null); router.refresh();
    } catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  }
  return (
    <section id="reset-requests" className="mb-6 scroll-mt-24 overflow-hidden rounded-xl border border-amber-300 bg-white" data-testid="reset-requests">
      <h2 className="flex items-center gap-2 bg-amber-50 px-4 py-3 font-semibold text-forest-950"><KeyRound className="size-4 text-ember-600" />New PIN or password requests</h2>
      {done ? (
        <div className="border-t border-amber-200 px-4 py-4" role="status" data-testid="reset-done">
          <p className="text-sm text-ink-700">New {done.kind === 'pin' ? 'PIN' : 'password'} for <b className="text-forest-950">{done.name}</b>. Give it to them in person. It is not shown again after you leave this page.</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code className="rounded-lg bg-sand-100 px-4 py-2 text-lg font-bold tracking-wider text-forest-950">{done.value}</code>
            <button type="button" className={btn.secondary} onClick={async () => { try { await navigator.clipboard.writeText(done.value); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* clipboard blocked */ } }}>{copied ? <Check className="size-4" /> : <Copy className="size-4" />}{copied ? 'Copied' : 'Copy'}</button>
            <button type="button" className={btn.ghost} onClick={() => setDone(null)}>Done</button>
          </div>
        </div>
      ) : null}
      <ul className="divide-y divide-ink-100 border-t border-amber-200">
        {rows.map((r) => (
          <li key={r.id} className="px-4 py-3" data-testid={`reset-${r.user_id}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold text-forest-950">{r.name}</p>
                <p className="text-xs text-ink-500">{[r.job_title, r.phone, r.when].filter(Boolean).join(' · ')}</p>
                {r.note ? <p className="mt-1 text-sm text-ink-700">{r.note}</p> : null}
                {r.via === 'login' ? <p className="mt-1 text-xs text-ink-500">Sent from the sign-in page. Make sure it was really {r.name} before you hand anything over.</p> : null}
              </div>
              {open === r.id ? null : (
                <div className="flex gap-2">
                  <button type="button" className={btn.primary} onClick={() => { setOpen(r.id); setKind('pin'); setValue(''); setErr(''); setDone(null); }}>Accept</button>
                  <button type="button" className={btn.ghost} disabled={busy} onClick={() => send(r, { decline: true })}>Decline</button>
                </div>
              )}
            </div>
            {open === r.id ? (
              <form className="mt-3 max-w-xl rounded-lg bg-sand-50 p-3" onSubmit={(e) => { e.preventDefault(); void send(r, { [kind]: value }); }}>
                {r.pin_only ? null : (
                  <div className="mb-3 inline-flex rounded-lg bg-white p-1 text-sm font-semibold ring-1 ring-ink-100">
                    {(['pin', 'password'] as const).map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => { setKind(k); setValue(''); setErr(''); }} className={`rounded-md px-3 py-1.5 ${kind === k ? 'bg-forest-800 text-white' : 'text-ink-700'}`}>{k === 'pin' ? 'New PIN' : 'New password'}</button>)}
                  </div>
                )}
                <label className="block text-sm">{kind === 'pin' ? 'New PIN (8 to 64 characters)' : 'New password (12+ characters, letters and numbers)'}
                  <span className="mt-1 flex gap-2">
                    <input value={value} onChange={(e) => setValue(e.target.value)} autoComplete="off" spellCheck={false} required className={`${inputCls} font-mono`} data-testid="reset-value" />
                    <button type="button" className={`${btn.secondary} shrink-0 whitespace-nowrap`} onClick={() => { setValue(makeCode(kind === 'pin' ? 8 : 14)); setErr(''); }} data-testid="reset-make"><RefreshCw className="size-4" />Make one</button>
                  </span>
                </label>
                {err ? <p role="alert" className="mt-1 text-xs font-medium text-ember-700">{err}</p> : null}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button className={btn.primary} disabled={busy || !value}>{busy ? <Loader2 className="size-4 animate-spin" /> : null}Set and close request</button>
                  <button type="button" className={btn.ghost} onClick={() => setOpen(null)}>Cancel</button>
                </div>
              </form>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** On a staff member's own account page: ask the super admin for a new PIN or password. */
export function AskResetForm({ waiting }: { waiting: boolean }) {
  const { api, toast } = useAdmin();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(waiting);
  if (sent) return <p className="text-sm text-ink-700" data-testid="reset-waiting">Your request is with the admin. They will set a new one and give it to you in person.</p>;
  return (
    <form className="max-w-md space-y-3" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      try { await api('/api/erp/account/reset-request', { body: { note: new FormData(e.currentTarget).get('note') } }); setSent(true); }
      catch (x) { toast((x as Error).message, 'error'); }
      finally { setBusy(false); }
    }}>
      <p className="text-sm text-ink-700">Forgot your PIN or password, or want a new one? Ask the admin. They set it and give it to you.</p>
      <label className="block text-sm">Message (optional)<input name="note" maxLength={250} placeholder="e.g. I forgot my PIN" className={`${inputCls} mt-1`} /></label>
      <button className={btn.primary} disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : null}Ask for a new PIN or password</button>
    </form>
  );
}
