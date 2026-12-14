'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Download, Eye, FileText, Loader2, Plus, Save, Trash2, Upload } from 'lucide-react';
import { useAdmin } from './AdminProvider';
import { btn, inputCls } from './ui';
import { cn } from '@/lib/cn';

type Item = { key: string; label_bn: string; label_en: string; note_bn: string; note_en: string; required: boolean; extra: boolean };
type Doc = { id: number; item_key: string; label: string; original_name: string; mime: string; size: number; uploaded_by: string; created_at: string };
type Row = { label_bn: string; label_en: string; note_bn: string; note_en: string; required: boolean };

/** Booking detail: the document checklist, files received, staff upload, and extra items for this guest. */
export function BookingDocs({ id, items, docs, canEdit, source }: { id: number; items: Item[]; docs: Doc[]; canEdit: boolean; source: string | null }) {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [busy, setBusy] = useState('');
  const [item, setItem] = useState(items[0]?.key || 'other');
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<Row[]>(items.filter((i) => i.extra).map(({ label_bn, label_en, note_bn, note_en, required }) => ({ label_bn, label_en, note_bn, note_en, required })));
  const base = `/api/erp/bookings/${id}/documents`;
  const kb = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

  async function run(key: string, fn: () => Promise<unknown>, msg: string) {
    setBusy(key);
    try { await fn(); toast(msg); router.refresh(); return true; } catch (e) { toast((e as Error).message, 'error'); return false; } finally { setBusy(''); }
  }
  const groups = [...items.map((i) => ({ key: i.key, label: i.label_en || i.label_bn, required: i.required })), { key: 'other', label: 'Other documents', required: false }];
  const missing = items.filter((i) => i.required && !docs.some((d) => d.item_key === i.key));

  return (
    <div className="space-y-5" data-testid="booking-docs">
      {items.length ? (
        <p className={cn('rounded-lg px-3 py-2 text-sm font-medium', missing.length ? 'bg-amber-50 text-amber-900' : 'bg-forest-50 text-forest-900')}>
          {missing.length ? `Waiting for: ${missing.map((m) => m.label_en || m.label_bn).join(', ')}` : 'All required documents received.'}
        </p>
      ) : <p className="text-sm text-ink-500">No checklist yet. Add &quot;Documents to collect&quot; on the {source || 'visa / tour'} in Travel content, or add items for this guest below.</p>}

      <ul className="divide-y divide-ink-100 rounded-lg border border-ink-100">
        {groups.map((g) => {
          const mine = docs.filter((d) => d.item_key === g.key);
          if (g.key === 'other' && !mine.length) return null;
          return (
            <li key={g.key} className="p-3">
              <p className="text-sm font-semibold text-ink-900">{g.label} <span className={cn('ml-1 rounded-full px-2 py-0.5 text-xs', mine.length ? 'bg-forest-100 text-forest-800' : g.required ? 'bg-ember-50 text-ember-700' : 'bg-ink-50 text-ink-500')}>{mine.length ? `${mine.length} file${mine.length > 1 ? 's' : ''}` : g.required ? 'missing' : 'optional'}</span></p>
              {mine.map((d) => (
                <div key={d.id} className="mt-2 flex flex-wrap items-center gap-2 text-sm" data-doc={d.id}>
                  <FileText aria-hidden className="size-4 text-forest-700" />
                  <span className="min-w-0 flex-1 truncate">{d.original_name} <span className="text-ink-500">· {kb(d.size)} · {d.uploaded_by === 'staff' ? 'staff' : 'customer'} · {String(d.created_at).slice(0, 16)}</span></span>
                  <a className={btn.secondary} href={`${base}/${d.id}`} target="_blank" rel="noreferrer"><Eye className="size-4" />View</a>
                  <a className={btn.secondary} href={`${base}/${d.id}?download=1`}><Download className="size-4" />Download</a>
                  {canEdit ? <button type="button" className={btn.danger} disabled={!!busy} onClick={() => confirm(`Delete ${d.original_name}?`) && run(`d${d.id}`, () => api(`${base}?doc=${d.id}`, { method: 'DELETE' }), 'Document deleted')}>{busy === `d${d.id}` ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}</button> : null}
                </div>
              ))}
            </li>
          );
        })}
      </ul>

      {canEdit ? (
        <>
          <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (!file) return; const f = new FormData(); f.set('item', item); f.set('file', file); void run('up', () => api(base, { method: 'POST', form: f }), 'Document uploaded').then((ok) => { if (ok) { setFile(null); (e.target as HTMLFormElement).reset(); } }); }}>
            <label className="min-w-40 flex-1 text-sm"><span className="mb-1 block font-medium">Upload for the guest</span>
              <select className={inputCls} value={item} onChange={(e) => setItem(e.target.value)}>{groups.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}</select></label>
            <input type="file" aria-label="Document file" accept="image/jpeg,image/png,image/webp,application/pdf" className="text-sm" onChange={(e) => setFile(e.target.files?.[0] || null)} />
            <button className={btn.secondary} disabled={!!busy || !file}>{busy === 'up' ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}Upload</button>
          </form>

          <details className="rounded-lg border border-ink-100 p-3" open={!items.length}>
            <summary className="cursor-pointer text-sm font-semibold">Ask this guest for more documents</summary>
            <p className="mt-2 text-xs text-ink-500">Shown on the guest&apos;s booking page as extra upload boxes, after the visa / tour checklist.</p>
            <div className="mt-3 space-y-2">
              {rows.map((r, i) => (
                <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto]">
                  <input className={inputCls} aria-label="Document (English)" placeholder="Document (English), e.g. Bank statement" value={r.label_en} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, label_en: e.target.value } : x)))} />
                  <input className={inputCls} aria-label="Document (বাংলা)" placeholder="বাংলায় নাম" value={r.label_bn} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, label_bn: e.target.value } : x)))} />
                  <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={r.required} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, required: e.target.checked } : x)))} />Required</label>
                  <button type="button" className={btn.danger} aria-label="Remove item" onClick={() => setRows(rows.filter((_, j) => j !== i))}><Trash2 className="size-4" /></button>
                </div>
              ))}
            </div>
            <div className="mt-3 flex gap-2">
              <button type="button" className={btn.secondary} onClick={() => setRows([...rows, { label_bn: '', label_en: '', note_bn: '', note_en: '', required: true }])}><Plus className="size-4" />Add item</button>
              <button type="button" className={btn.primary} disabled={!!busy} onClick={() => run('items', () => api(base, { method: 'PATCH', body: { items: rows } }), 'Document list saved')}>{busy === 'items' ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}Save list</button>
            </div>
          </details>
        </>
      ) : null}
    </div>
  );
}
