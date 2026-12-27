'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Loader2, UserPlus } from 'lucide-react';
import { LEAD_SOURCES } from '@/lib/leads';
import { ApiError, useAdmin } from './AdminProvider';
import { btn, inputCls } from './ui';

/** Staff write down a guest who called or messaged. It counts as a lead they brought. */
export function AddLead({ users, me, canAssign, open: start = false }: { users: { id: number; name: string }[]; me: number; canAssign: boolean; open?: boolean }) {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [open, setOpen] = useState(start);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { if (!open) return; const k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [open]);
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true); setError('');
    try {
      let r: { id: number };
      try { r = await api('/api/erp/enquiries', { body }); }
      catch (x) {
        if (!(x instanceof ApiError) || x.status !== 409 || !confirm(`${x.message}\n\nSave it anyway?`)) throw x;
        r = await api('/api/erp/enquiries', { body: { ...body, allow_twice: true } });
      }
      toast('Lead saved'); setOpen(false); router.push(`/erp/enquiries/${r.id}`); router.refresh();
    } catch (x) { setError((x as Error).message); } finally { setBusy(false); }
  }
  const L = 'text-sm font-medium text-ink-700';
  return (
    <>
      <button type="button" className={btn.primary} onClick={() => setOpen(true)} data-testid="add-lead"><UserPlus className="size-4" />Add a lead</button>
      {open ? (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-ink-900/50 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) setOpen(false); }}>
          <form onSubmit={save} role="dialog" aria-modal="true" aria-label="Add a lead" className="grid w-full max-w-lg gap-3 rounded-2xl bg-white p-6 text-left shadow-xl sm:grid-cols-2" data-testid="lead-form">
            <div className="sm:col-span-2"><h2 className="text-lg font-bold text-ink-900">Add a lead</h2><p className="text-sm text-ink-500">Someone called or messaged and wants to travel. Write it down so nobody forgets to call back.</p></div>
            <label className={L}>Name<input name="name" required minLength={2} maxLength={120} autoFocus className={`${inputCls} mt-1`} /></label>
            <label className={L}>Phone / WhatsApp<input name="phone" required inputMode="tel" maxLength={20} placeholder="01XXXXXXXXX" className={`${inputCls} mt-1`} /></label>
            <label className={L}>Where from<select name="source" defaultValue="whatsapp" className={`${inputCls} mt-1`}>{Object.entries(LEAD_SOURCES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label className={L}>Wants to go<input name="destination" maxLength={160} placeholder="e.g. Tanguar Haor, 2 nights" className={`${inputCls} mt-1`} /></label>
            <label className={`${L} sm:col-span-2`}>What they said (optional)<textarea name="message" rows={3} maxLength={3000} className={`${inputCls} mt-1`} /></label>
            {canAssign ? <label className={`${L} sm:col-span-2`}>Who takes care of it<select name="assigned_to" defaultValue={me} className={`${inputCls} mt-1`}>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label> : null}
            {error ? <p role="alert" className="text-sm font-medium text-ember-700 sm:col-span-2">{error}</p> : null}
            <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" className={btn.secondary} onClick={() => setOpen(false)}>Cancel</button><button className={btn.primary} disabled={busy} data-testid="lead-save">{busy ? <Loader2 className="size-4 animate-spin" /> : null}Save lead</button></div>
          </form>
        </div>
      ) : null}
    </>
  );
}
