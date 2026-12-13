'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Loader2 } from 'lucide-react';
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
      <select aria-label="Role" value={u.role} disabled={self} onChange={(e) => patch({ role: e.target.value }, 'Role updated')} className={`${inputCls} w-auto py-1 text-sm`}>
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

export function PasswordForm() {
  const { api, toast } = useAdmin();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<Record<string, string>>({});
  return (
    <form className="max-w-md space-y-3" onSubmit={async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const f = new FormData(form);
      if (f.get('next') !== f.get('confirm')) { setErr({ confirm: 'Does not match' }); return; }
      setBusy(true);
      try { await api('/api/erp/account/password', { body: { current: f.get('current'), next: f.get('next') } }); setErr({}); form.reset(); toast('Password changed. Other devices were signed out.'); }
      catch (x) { setErr((x as ApiError).details || {}); toast((x as Error).message, 'error'); }
      finally { setBusy(false); }
    }}>
      {[['current', 'Current password', 'current-password'], ['next', 'New password (12+ characters, letters and numbers)', 'new-password'], ['confirm', 'Confirm new password', 'new-password']].map(([n, l, ac]) => (
        <label key={n} className="block text-sm">{l}<input name={n} type="password" autoComplete={ac} required aria-invalid={!!err[n] || undefined} className={`${inputCls} mt-1`} />{err[n] ? <span className="text-xs text-ember-700">{err[n]}</span> : null}</label>
      ))}
      <button className={btn.primary} disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : null}Change password</button>
    </form>
  );
}

export function PinForm({ hasPin }: { hasPin: boolean }) {
  const { api, toast } = useAdmin();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<Record<string, string>>({});
  const [active, setActive] = useState(hasPin);
  const submit = async (form: HTMLFormElement, remove: boolean) => {
    const f = new FormData(form);
    if (!remove && f.get('pin') !== f.get('confirm')) { setErr({ confirm: 'Does not match' }); return; }
    setBusy(true);
    try {
      await api('/api/erp/account/pin', { body: { current: f.get('current'), pin: f.get('pin'), remove } });
      setErr({}); form.reset(); setActive(!remove);
      toast(remove ? 'PIN removed. Sign in with email and password.' : 'PIN saved. You can now sign in to the ERP with it.');
    } catch (x) { setErr((x as ApiError).details || {}); toast((x as Error).message, 'error'); }
    finally { setBusy(false); }
  };
  return (
    <form className="max-w-md space-y-3" onSubmit={(e) => { e.preventDefault(); void submit(e.currentTarget, false); }}>
      <p className="text-sm text-ink-500">
        {active ? 'A PIN is set for your account.' : 'No PIN yet.'} The PIN alone signs you in, so treat it like a password: 8 to 64 characters, ideally letters, numbers and symbols, never a phone number or date of birth. Do not share it in chat or email. Five wrong tries lock PIN sign-in for 15 minutes.
      </p>
      <label className="block text-sm">Current password or current PIN<input name="current" type="password" autoComplete="current-password" required aria-invalid={!!err.current || undefined} className={`${inputCls} mt-1`} />{err.current ? <span className="text-xs text-ember-700">{err.current}</span> : null}</label>
      <label className="block text-sm">New PIN (8 to 64 characters)<input name="pin" type="password" minLength={8} maxLength={64} autoComplete="new-password" required aria-invalid={!!err.pin || undefined} className={`${inputCls} mt-1`} />{err.pin ? <span className="text-xs text-ember-700">{err.pin}</span> : null}</label>
      <label className="block text-sm">Confirm PIN<input name="confirm" type="password" autoComplete="new-password" required aria-invalid={!!err.confirm || undefined} className={`${inputCls} mt-1`} />{err.confirm ? <span className="text-xs text-ember-700">{err.confirm}</span> : null}</label>
      <div className="flex flex-wrap gap-2">
        <button className={btn.primary} disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : null}{active ? 'Change PIN' : 'Set PIN'}</button>
        {active ? (
          <button type="button" className={btn.secondary} disabled={busy} onClick={(e) => { const form = e.currentTarget.form!; if (!(form.elements.namedItem('current') as HTMLInputElement).value) { setErr({ current: 'Required' }); return; } void submit(form, true); }}>Remove PIN</button>
        ) : null}
      </div>
    </form>
  );
}
