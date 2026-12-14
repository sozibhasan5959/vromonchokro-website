'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, FileText, Loader2, Trash2, Upload } from 'lucide-react';
import type { Dict } from '@/lib/dictionary';
import { cn } from '@/lib/cn';

type Item = { key: string; label: string; note: string; required: boolean };
type Doc = { id: number; item_key: string; original_name: string; size: number; uploaded_by: string; created_at: string };

/** Customer document checklist on the booking page: one upload box per item, plus "other documents". */
export function DocumentUploader({ token, items, docs, t, closed }: { token: string; items: Item[]; docs: Doc[]; t: Dict; closed: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState<{ key: string; msg: string } | null>(null);
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});
  const url = `/api/public/booking/${token}/documents`;
  const T = t as Record<string, string>;

  async function upload(key: string, file: File | undefined) {
    if (!file) return;
    setErr(null);
    if (file.size > 10 * 1048576) { setErr({ key, msg: t.docTooLarge }); return; }
    setBusy(key);
    try {
      const f = new FormData(); f.set('item', key); f.set('file', file);
      const res = await fetch(url, { method: 'POST', body: f });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setErr({ key, msg: T[data.error] || (res.status === 429 ? t.tooMany : t.serverError) });
      else router.refresh();
    } catch { setErr({ key, msg: t.serverError }); }
    finally { setBusy(''); if (inputs.current[key]) inputs.current[key]!.value = ''; }
  }
  async function remove(d: Doc) {
    if (!confirm(t.docRemoveConfirm)) return;
    setBusy(`del${d.id}`);
    const res = await fetch(url, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: d.id }) }).catch(() => null);
    setBusy('');
    if (res?.ok) router.refresh(); else setErr({ key: d.item_key, msg: t.serverError });
  }

  const all: Item[] = [...items, { key: 'other', label: t.docOther, note: t.docOtherHint, required: false }];
  const missing = items.filter((i) => i.required && !docs.some((d) => d.item_key === i.key));
  const kb = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

  return (
    <section className="mt-6 rounded-2xl border border-sand-200 bg-white p-5 sm:p-6" data-testid="customer-docs" aria-labelledby="docs-h">
      <h2 id="docs-h" className="text-xl font-bold text-forest-950">{t.docsTitle}</h2>
      <p className="mt-1 text-ink-700">{t.docsIntro} <span className="text-sm text-ink-500">{t.docsFormats}</span></p>
      {items.length && !missing.length ? <p role="status" className="mt-4 flex items-center gap-2 rounded-xl bg-forest-50 px-4 py-3 font-semibold text-forest-900" data-testid="docs-done"><CheckCircle2 aria-hidden className="size-5" />{t.docAllDone}</p> : null}
      <ul className="mt-5 divide-y divide-sand-200 border-y border-sand-200">
        {all.map((i) => {
          const mine = docs.filter((d) => d.item_key === i.key);
          const done = mine.length > 0;
          return (
            <li key={i.key} className="py-4" data-doc-item={i.key}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-ink-900">
                    {i.label}
                    {i.key !== 'other' ? <span className={cn('ml-2 rounded-full px-2 py-0.5 align-middle text-xs font-semibold', done ? 'bg-forest-100 text-forest-800' : i.required ? 'bg-ember-50 text-ember-700' : 'bg-sand-100 text-ink-500')}>{done ? t.docUploaded : i.required ? `${t.docRequired} · ${t.docMissingTag}` : t.docOptional}</span> : null}
                  </p>
                  {i.note ? <p className="mt-0.5 text-sm text-ink-500">{i.note}</p> : null}
                </div>
                {!closed ? (
                  <label className={cn('inline-flex cursor-pointer items-center gap-2 rounded-md px-4 py-2 text-sm font-semibold', done ? 'border border-forest-700 text-forest-800 hover:bg-forest-50' : 'bg-forest-800 text-white hover:bg-forest-900', busy && 'pointer-events-none opacity-60')}>
                    {busy === i.key ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Upload aria-hidden className="size-4" />}
                    {busy === i.key ? t.docUploading : done ? t.docUploadMore : t.docUploadBtn}
                    <input ref={(el) => { inputs.current[i.key] = el; }} type="file" className="sr-only" accept="image/jpeg,image/png,image/webp,application/pdf"
                      aria-label={`${i.label}: ${t.docUploadBtn}`} disabled={!!busy} onChange={(e) => upload(i.key, e.target.files?.[0])} />
                  </label>
                ) : null}
              </div>
              {mine.length ? (
                <ul className="mt-3 space-y-2">
                  {mine.map((d) => (
                    <li key={d.id} className="flex items-center gap-3 rounded-lg bg-sand-50 px-3 py-2 text-sm">
                      <FileText aria-hidden className="size-4 shrink-0 text-forest-700" />
                      <span className="min-w-0 flex-1 truncate">{d.original_name} <span className="text-ink-500">· {kb(d.size)}{d.uploaded_by === 'staff' ? ` · ${t.docByOffice}` : ''}</span></span>
                      {d.uploaded_by === 'customer' && !closed ? (
                        <button type="button" className="inline-flex items-center gap-1 text-ember-700 hover:underline" disabled={!!busy} onClick={() => remove(d)}>
                          {busy === `del${d.id}` ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Trash2 aria-hidden className="size-4" />}{t.docRemove}
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : null}
              {err?.key === i.key ? <p role="alert" className="mt-2 text-sm font-medium text-ember-700">{err.msg}</p> : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
