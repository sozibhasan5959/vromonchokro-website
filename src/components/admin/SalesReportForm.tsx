'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Loader2, Trash2 } from 'lucide-react';
import { useAdmin } from './AdminProvider';
import { btn, inputCls } from './ui';

export type ReportValues = { leads: number; calls: number; bookings_count: number; sales_amount: string | number; collected_amount: string | number; note: string | null };

/** One member's sales report for one day: fill in or correct it. */
export function SalesReportForm({ day, userId, forName, value, canEdit, canDelete, erp }: {
  day: string; userId: number; forName: string | null; value: ReportValues | null; canEdit: boolean; canDelete: boolean;
  erp: { n: number; total: number } | null;
}) {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [busy, setBusy] = useState('');
  async function send(action: 'save' | 'delete', body: Record<string, unknown> = {}) {
    setBusy(action);
    try {
      await api('/api/erp/sales', { method: 'POST', body: { action, day, user_id: userId, ...body } });
      toast(action === 'save' ? 'Report saved' : 'Report removed');
      router.refresh();
    } catch (e) { toast((e as Error).message, 'error'); }
    finally { setBusy(''); }
  }
  const num = (v: unknown) => (v === null || v === undefined ? '' : String(Number(v)));
  return (
    <form key={`${userId}-${day}-${value ? 'y' : 'n'}`} className="rounded-xl border-2 border-forest-200 bg-white p-5" data-testid="sales-form"
      onSubmit={(e) => { e.preventDefault(); void send('save', Object.fromEntries(new FormData(e.currentTarget))); }}>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold text-ink-900">{forName ? `${forName}'s report` : 'My report'} · {new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}</h2>
        <p className="text-xs text-ink-500">{value ? 'Submitted. You can still correct it.' : 'Not submitted yet.'}{erp ? ` · ERP: ${erp.n} booking${erp.n === 1 ? '' : 's'} taken, ৳${Math.round(erp.total).toLocaleString('en-IN')}` : ''}</p>
      </div>
      <fieldset disabled={!canEdit || !!busy} className="grid gap-3 sm:grid-cols-5">
        <label><span className="mb-1 block text-xs font-semibold text-ink-700">Leads / enquiries</span><input name="leads" type="number" min={0} className={inputCls} defaultValue={num(value?.leads)} data-testid="sr-leads" /></label>
        <label><span className="mb-1 block text-xs font-semibold text-ink-700">Calls &amp; messages</span><input name="calls" type="number" min={0} className={inputCls} defaultValue={num(value?.calls)} data-testid="sr-calls" /></label>
        <label><span className="mb-1 block text-xs font-semibold text-ink-700">Bookings closed</span><input name="bookings_count" type="number" min={0} className={inputCls} defaultValue={num(value?.bookings_count)} data-testid="sr-bookings" /></label>
        <label><span className="mb-1 block text-xs font-semibold text-ink-700">Sales value (BDT)</span><input name="sales_amount" type="number" min={0} step="0.01" className={inputCls} defaultValue={num(value?.sales_amount)} data-testid="sr-sales" /></label>
        <label><span className="mb-1 block text-xs font-semibold text-ink-700">Cash collected (BDT)</span><input name="collected_amount" type="number" min={0} step="0.01" className={inputCls} defaultValue={num(value?.collected_amount)} data-testid="sr-collected" /></label>
        <label className="sm:col-span-5"><span className="mb-1 block text-xs font-semibold text-ink-700">Note <span className="font-normal text-ink-400">who you spoke to, follow-ups, problems</span></span><textarea name="note" rows={2} maxLength={2000} className={inputCls} defaultValue={value?.note || ''} data-testid="sr-note" /></label>
      </fieldset>
      {canEdit ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <button className={btn.primary} disabled={!!busy} data-testid="sr-save">{busy === 'save' ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}{value ? 'Update report' : 'Submit report'}</button>
          {canDelete && value ? <button type="button" className={btn.danger} disabled={!!busy} onClick={() => confirm('Remove this report?') && send('delete')}><Trash2 className="size-4" />Remove</button> : null}
        </div>
      ) : <p className="mt-3 text-xs text-ink-500">This day can no longer be changed here. Ask an admin.</p>}
    </form>
  );
}
