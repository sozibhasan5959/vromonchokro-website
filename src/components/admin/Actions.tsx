'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useAdmin } from './AdminProvider';
import { btn, inputCls } from './ui';

const STATUS_LABEL: Record<string, string> = { new: 'New', contacted: 'Contacted', follow_up: 'Follow-up', confirmed: 'Confirmed', cancelled: 'Cancelled' };

export function EnquiryControls({ id, status, assignedTo, users }: { id: number; status: string; assignedTo: number | null; users: { id: number; name: string }[] }) {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function patch(body: Record<string, unknown>, msg: string) {
    setBusy(true);
    try { await api(`/api/erp/enquiries/${id}`, { method: 'PATCH', body }); toast(msg); router.refresh(); }
    catch (e) { toast((e as Error).message, 'error'); }
    finally { setBusy(false); }
  }
  return (
    <div className="space-y-5">
      <div>
        <p className="mb-2 text-sm font-medium text-ink-700">Status</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Enquiry status">
          {Object.entries(STATUS_LABEL).map(([k, label]) => (
            <button key={k} type="button" disabled={busy || k === status} aria-pressed={k === status}
              onClick={() => { if (k === 'confirmed' && !confirm('Mark as confirmed? Do this only after you have confirmed availability and price with the guest.')) return; patch({ status: k }, `Marked ${label}`); }}
              className={cn('rounded-full border px-3 py-1.5 text-sm font-semibold transition', k === status ? 'border-forest-800 bg-forest-800 text-white' : 'border-ink-100 bg-white text-ink-700 hover:border-forest-600')}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div>
        <label htmlFor="assign" className="mb-2 block text-sm font-medium text-ink-700">Assigned to</label>
        <select id="assign" disabled={busy} value={assignedTo ?? ''} onChange={(e) => patch({ assigned_to: e.target.value || null }, 'Assignment saved')} className={inputCls}>
          <option value="">Unassigned</option>
          {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
      </div>
    </div>
  );
}

export function NoteForm({ id }: { id: number }) {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form className="space-y-2" onSubmit={async (e) => {
      e.preventDefault();
      if (!note.trim()) return;
      setBusy(true);
      try { await api(`/api/erp/enquiries/${id}/notes`, { body: { note } }); setNote(''); toast('Note added'); router.refresh(); }
      catch (err) { toast((err as Error).message, 'error'); }
      finally { setBusy(false); }
    }}>
      <label htmlFor="note" className="sr-only">Internal note</label>
      <textarea id="note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Internal note (only staff can see this)" className={inputCls} />
      <button className={btn.primary} disabled={busy || !note.trim()}>{busy ? <Loader2 className="size-4 animate-spin" /> : null}Add note</button>
    </form>
  );
}

export function RowButton({ path, method, body, label, confirmText, danger, className }: { path: string; method: string; body?: unknown; label: React.ReactNode; confirmText?: string; danger?: boolean; className?: string }) {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" disabled={busy} className={className || (danger ? `${btn.ghost} hover:text-ember-600` : btn.secondary)}
      onClick={async () => {
        if (confirmText && !confirm(confirmText)) return;
        setBusy(true);
        try { await api(path, { method, body }); router.refresh(); }
        catch (e) { toast((e as Error).message, 'error'); }
        finally { setBusy(false); }
      }}>
      {busy ? <Loader2 className="size-4 animate-spin" /> : label}
    </button>
  );
}

export function DeleteIcon() { return <Trash2 className="size-4" />; }

/** Quick "who handles this" picker on the enquiry list. */
export function AssignSelect({ id, assignedTo, users }: { id: number; assignedTo: number | null; users: { id: number; name: string }[] }) {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <select aria-label="Assign to" disabled={busy} value={assignedTo ?? ''} data-testid="assign-select"
      onChange={async (e) => {
        setBusy(true);
        try { await api(`/api/erp/enquiries/${id}`, { method: 'PATCH', body: { assigned_to: e.target.value || null } }); toast(e.target.value ? 'Assigned' : 'Unassigned'); router.refresh(); }
        catch (err) { toast((err as Error).message, 'error'); }
        finally { setBusy(false); }
      }}
      className={cn(inputCls, 'w-40 py-1 text-sm', !assignedTo && 'border-amber-300 bg-amber-50')}>
      <option value="">Not assigned</option>
      {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
    </select>
  );
}
