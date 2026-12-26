'use client';

import Link from 'next/link';
import { useRef } from 'react';
import { ExternalLink, X } from 'lucide-react';
import { Badge, fmtDate } from './ui';

export type PayRow = { id: number; amount: number; method: string; channel: string; status: string; trx_id: string | null; sender: string | null; submitted_by: string | null; proof_doc_id?: number | null; created_at: string };
type Props = { bookingId: number; invoiceNo: string; status: string; total: number; paid: number; payments: PayRow[]; label?: string };

const tk = (n: unknown) => `৳${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

/** Payment status badge that opens the booking's payments (method, amount, TrxID, sender, state). */
export function PayStatusButton({ bookingId, invoiceNo, status, total, paid, payments, label }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const due = Math.max(0, total - paid);
  return (
    <>
      <button type="button" onClick={() => ref.current?.showModal()} className="rounded-full outline-offset-2 hover:opacity-80" title="Show payment details" aria-haspopup="dialog" data-testid="pay-status-btn">
        <Badge value={label || status} />
      </button>
      <dialog ref={ref} onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close(); }} aria-label={`Payments for ${invoiceNo}`}
        className="m-auto w-[min(92vw,560px)] rounded-xl p-0 text-left text-sm text-ink-900 shadow-2xl backdrop:bg-forest-950/50" data-testid="pay-dialog">
        <div className="flex items-center justify-between gap-3 border-b border-ink-100 px-5 py-3.5">
          <div><p className="font-mono font-bold text-forest-950">{invoiceNo}</p><p className="text-xs text-ink-500">Payment details</p></div>
          <button type="button" onClick={() => ref.current?.close()} aria-label="Close" className="grid size-8 place-items-center rounded-md hover:bg-ink-100"><X className="size-4" /></button>
        </div>
        <div className="grid grid-cols-3 gap-2 px-5 pt-4 text-center">
          <div className="rounded-lg bg-sand-100 p-2"><p className="text-xs text-ink-500">Total</p><p className="font-bold tabular-nums">{total ? tk(total) : '–'}</p></div>
          <div className="rounded-lg bg-forest-50 p-2"><p className="text-xs text-ink-500">Paid (verified)</p><p className="font-bold tabular-nums text-forest-800">{tk(paid)}</p></div>
          <div className="rounded-lg bg-ember-50 p-2"><p className="text-xs text-ink-500">Due</p><p className="font-bold tabular-nums text-ember-700">{tk(due)}</p></div>
        </div>
        <div className="px-5 py-4">
          {payments.length ? (
            <ul className="divide-y divide-ink-100 rounded-lg border border-ink-100">
              {payments.map((p) => (
                <li key={p.id} className="flex items-start justify-between gap-3 px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="font-semibold capitalize">{p.method} <span className="text-xs font-normal text-ink-500">· {p.channel}{p.submitted_by ? ` · by ${p.submitted_by}` : ''}</span></p>
                    {p.trx_id ? <p className="font-mono text-xs">TrxID: <span className="select-all">{p.trx_id}</span></p> : null}
                    {p.sender ? <p className="text-xs text-ink-500">From {p.sender}</p> : null}
                    {p.proof_doc_id ? <a href={`/api/erp/bookings/${bookingId}/documents/${p.proof_doc_id}`} target="_blank" rel="noopener noreferrer" className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-forest-800 underline" data-testid="proof-link">Screenshot</a> : null}
                    <p className="text-xs text-ink-500">{fmtDate(String(p.created_at).replace('T', ' '), true)}</p>
                  </div>
                  <div className="shrink-0 text-right"><p className="font-bold tabular-nums">{tk(p.amount)}</p><Badge value={p.status} /></div>
                </li>
              ))}
            </ul>
          ) : <p className="rounded-lg bg-sand-100 px-3 py-3 text-ink-700">No payment yet.</p>}
        </div>
        <div className="flex justify-end border-t border-ink-100 px-5 py-3">
          <Link href={`/erp/bookings/${bookingId}#payments`} className="inline-flex items-center gap-1.5 rounded-md bg-forest-800 px-3 py-2 text-sm font-semibold text-white hover:bg-forest-900">Open booking to verify<ExternalLink className="size-4" /></Link>
        </div>
      </dialog>
    </>
  );
}
