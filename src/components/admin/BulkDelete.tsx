'use client';

import { useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Loader2, Trash2, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useAdmin } from './AdminProvider';
import { btn, inputCls } from './ui';

/** Asks for the password before something is deleted for good. */
export function PasswordDialog({ title, children, action = 'Delete for good', busy, error, onClose, onSubmit }: { title: string; children?: React.ReactNode; action?: string; busy: boolean; error: string; onClose: () => void; onSubmit: (password: string) => void }) {
  const [pw, setPw] = useState('');
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink-900/50 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <form role="dialog" aria-modal="true" aria-label={title} data-testid="password-dialog" className="w-full max-w-md whitespace-normal rounded-2xl bg-white p-6 text-left shadow-xl" onKeyDown={(e) => { if (e.key === 'Escape' && !busy) onClose(); }} onSubmit={(e) => { e.preventDefault(); if (pw) onSubmit(pw); }}>
        <h2 className="text-lg font-bold text-ink-900">{title}</h2>
        <div className="mt-2 text-sm leading-relaxed text-ink-700">{children}</div>
        <label className="mt-4 grid gap-1 text-sm font-medium">Your password<input type="password" autoComplete="current-password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} data-testid="confirm-password" className={inputCls} /></label>
        {error ? <p role="alert" className="mt-2 text-sm font-medium text-ember-700">{error}</p> : null}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className={btn.secondary} onClick={onClose} disabled={busy}>Keep</button>
          <button className="inline-flex items-center gap-2 rounded-md bg-ember-600 px-4 py-2 text-sm font-semibold text-white hover:bg-ember-700 disabled:opacity-60" disabled={busy || !pw} data-testid="confirm-delete">{busy ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}{action}</button>
        </div>
      </form>
    </div>
  );
}

type Kind = 'bookings' | 'payments' | 'enquiries' | 'requests' | 'plans' | 'messages' | 'chats';
const NOTE: Record<Kind, string> = {
  bookings: 'Their payments, notes and documents go too, and the rooms become free again.',
  payments: 'Paid and due amounts of those bookings are counted again.',
  enquiries: 'Their notes go too.', requests: 'Their notes go too.', plans: 'Links you already sent to guests stop working.', messages: '', chats: '',
};
function useDelete(type: Kind, after?: string) {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (ids: number[], password: string) => {
    setBusy(true); setError('');
    try {
      const r = await api<{ deleted: number }>('/api/erp/cleanup', { body: { type, ids, password } });
      toast(r.deleted === 1 ? 'Deleted' : `${r.deleted} deleted`);
      if (after) router.push(after); router.refresh();
      return true;
    } catch (e) { setError((e as Error).message); return false; } finally { setBusy(false); }
  };
  return { busy, error, setError, run };
}

const Ctx = createContext<{ picked: Set<number>; toggle: (id: number) => void; all: () => void; ids: number[] } | null>(null);
/** Wrap a list: rows get <Pick id>, the head gets <PickAll>, and a bar with "Delete" appears once something is ticked. */
export function BulkDelete({ type, ids, enabled, children }: { type: Kind; ids: number[]; enabled: boolean; children: React.ReactNode }) {
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [open, setOpen] = useState(false);
  const { busy, error, setError, run } = useDelete(type);
  const key = ids.join(',');
  useEffect(() => { setPicked((p) => new Set([...p].filter((x) => key.split(',').includes(String(x))))); }, [key]);
  const value = useMemo(() => ({ picked, ids, toggle: (id: number) => setPicked((p) => { const n = new Set(p); if (!n.delete(id)) n.add(id); return n; }), all: () => setPicked((p) => (p.size === ids.length ? new Set() : new Set(ids))) }), [picked, ids]);
  if (!enabled) return <>{children}</>;
  const n = picked.size;
  return (
    <Ctx.Provider value={value}>
      {children}
      {n ? (
        <div className="fixed inset-x-0 bottom-4 z-40 mx-auto flex w-fit max-w-[calc(100vw-2rem)] items-center gap-3 rounded-xl bg-forest-950 py-2 pl-4 pr-2 text-sm text-white shadow-xl lg:translate-x-32" data-testid="bulk-bar">
          <span><b>{n}</b> selected</span>
          <button type="button" className="inline-flex items-center gap-2 rounded-lg bg-ember-600 px-4 py-2 font-semibold hover:bg-ember-700" onClick={() => { setError(''); setOpen(true); }} data-testid="bulk-delete"><Trash2 className="size-4" />Delete</button>
          <button type="button" className="rounded-lg p-2 hover:bg-white/10" onClick={() => setPicked(new Set())} aria-label="Clear selection"><X className="size-4" /></button>
        </div>
      ) : null}
      {open ? <PasswordDialog title={`Delete ${n} ${n === 1 ? type.replace(/ies$/, 'y').replace(/s$/, '') : type}?`} busy={busy} error={error} onClose={() => setOpen(false)} onSubmit={async (pw) => { if (await run([...picked], pw)) { setOpen(false); setPicked(new Set()); } }}>{NOTE[type]} This cannot be undone.</PasswordDialog> : null}
    </Ctx.Provider>
  );
}
export function Pick({ id, label, className }: { id: number; label: string; className?: string }) {
  const c = useContext(Ctx);
  return c ? <input type="checkbox" checked={c.picked.has(id)} onChange={() => c.toggle(id)} aria-label={`Select ${label}`} data-testid={`pick-${id}`} className={cn('size-4 accent-ember-600', className)} /> : null;
}
export function PickAll() {
  const c = useContext(Ctx);
  return c ? <input type="checkbox" checked={c.ids.length > 0 && c.picked.size === c.ids.length} onChange={c.all} aria-label="Select all on this page" data-testid="pick-all" className="size-4 accent-ember-600" /> : null;
}

/** Bin button for one record. */
export function DeleteOne({ type, id, what, after, label }: { type: Kind; id: number; what: string; /** Address to go to afterwards. */ after?: string; label?: string }) {
  const [open, setOpen] = useState(false);
  const { busy, error, setError, run } = useDelete(type, after);
  return (
    <>
      <button type="button" className={label ? btn.danger : cn(btn.ghost, 'text-ember-700 hover:bg-ember-50')} title={`Delete ${what}`} aria-label={`Delete ${what}`} data-testid={`delete-${type}-${id}`} onClick={() => { setError(''); setOpen(true); }}><Trash2 className="size-4" />{label}</button>
      {open ? <PasswordDialog title={`Delete ${what}?`} busy={busy} error={error} onClose={() => setOpen(false)} onSubmit={async (pw) => { if (await run([id], pw)) setOpen(false); }}>{NOTE[type]} This cannot be undone.</PasswordDialog> : null}
    </>
  );
}
