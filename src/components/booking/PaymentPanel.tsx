'use client';

import { useState } from 'react';
import { CheckCircle2, CreditCard, Loader2, Wallet } from 'lucide-react';
import { Field, inputCls } from '@/components/site/fields';
import { Honeypot, useFormSubmit } from '@/components/site/useFormSubmit';
import type { Dict } from '@/lib/dictionary';

type Manual = { code: string; title: string; instructions: string; details: [string, string][] };
type Props = {
  token: string; t: Dict; invoiceNo: string;
  online: { code: string; title: string }[];
  amounts: { advance: number | null; full: number; advanceLabel: string; fullLabel: string } | null;
  manual: Manual[]; dueLabel: string; due: number; onlineLocked: boolean;
};

export function PaymentPanel({ token, t, invoiceNo, online, amounts, manual, due, onlineLocked }: Props) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const payable = manual.filter((m) => m.code !== 'cash');
  const [method, setMethod] = useState(payable[0]?.code || '');
  const { state, submit } = useFormSubmit(`/api/public/booking/${token}/payment`);
  const fe = (k: string) => (state.fields?.[k] ? (t as Record<string, string>)[state.fields[k]] || t.required : undefined);

  async function pay(code: string, plan: 'advance' | 'full') {
    setBusy(`${code}:${plan}`); setErr('');
    try {
      const res = await fetch('/api/public/pay/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, method: code, plan }) });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.url) { window.location.assign(data.url); return; }
      setErr(data.error && data.error !== 'formError' ? (t as Record<string, string>)[data.error] || data.error : t.serverError);
    } catch { setErr(t.serverError); }
    setBusy(null);
  }

  return (
    <div className="space-y-6">
      {online.length ? (
        <div>
          <h3 className="flex items-center gap-2 font-bold text-forest-950"><CreditCard aria-hidden className="size-5 text-ember-600" />{t.payOnline}</h3>
          {amounts ? (
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {online.flatMap((g) => [
                amounts.advance ? (
                  <button key={`${g.code}-a`} type="button" disabled={!!busy} onClick={() => pay(g.code, 'advance')} className="flex flex-col items-start rounded-lg border-2 border-forest-800 px-4 py-3 text-left font-semibold text-forest-900 hover:bg-forest-50 disabled:opacity-60">
                    <span className="flex items-center gap-2">{busy === `${g.code}:advance` ? <Loader2 className="size-4 animate-spin" /> : null}{amounts.advanceLabel}</span><span className="text-xs font-normal text-ink-500">{g.title}</span>
                  </button>
                ) : null,
                <button key={`${g.code}-f`} type="button" disabled={!!busy} onClick={() => pay(g.code, 'full')} className="flex flex-col items-start rounded-lg bg-ember-600 px-4 py-3 text-left font-semibold text-white hover:bg-ember-700 disabled:opacity-60">
                  <span className="flex items-center gap-2">{busy === `${g.code}:full` ? <Loader2 className="size-4 animate-spin" /> : null}{amounts.fullLabel}</span><span className="text-xs font-normal text-white/80">{g.title}</span>
                </button>,
              ])}
            </div>
          ) : onlineLocked ? <p className="mt-2 rounded-md bg-sand-100 px-4 py-3 text-sm text-ink-700">{t.onlineAfterConfirm}</p> : null}
          {err ? <p role="alert" className="mt-2 text-sm text-ember-700">{err}</p> : null}
        </div>
      ) : null}

      {manual.length && due > 0 ? (
        <div>
          <h3 className="flex items-center gap-2 font-bold text-forest-950"><Wallet aria-hidden className="size-5 text-ember-600" />{t.manualPayment}</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {manual.map((m) => (
              <div key={m.code} className="rounded-lg border border-sand-200 bg-sand-50 p-4 text-sm">
                <p className="font-bold text-forest-950">{m.title}</p>
                {m.details.map(([k, v]) => <p key={k} className="mt-0.5 text-ink-700">{k}: <b className="select-all font-semibold text-ink-900">{v}</b></p>)}
                {m.instructions ? <p className="mt-2 text-ink-500">{m.instructions}</p> : null}
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-ink-500">{t.invoiceNo}: <b className="font-mono">{invoiceNo}</b></p>

          {payable.length ? (state.status === 'done' ? (
            <p role="status" className="mt-4 flex items-start gap-2 rounded-lg bg-forest-50 p-4 text-forest-900"><CheckCircle2 aria-hidden className="mt-0.5 size-5 shrink-0" />{t.paymentSubmitted}</p>
          ) : (
            <details className="mt-4 rounded-lg border border-sand-200 p-4">
              <summary className="cursor-pointer font-semibold text-forest-900">{t.iHavePaid}</summary>
              <form noValidate className="relative mt-4 grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void submit(e.currentTarget, { method }); }}>
                <Honeypot />
                {state.status === 'error' ? <p role="alert" className="text-sm text-ember-700 sm:col-span-2">{state.error === 'tooMany' ? t.tooMany : state.error === 'trxUsed' ? t.trxUsed : state.error === 'formError' ? t.formError : t.serverError}</p> : null}
                <Field label={t.paymentMethod} htmlFor="pm-method" error={fe('method')}>
                  <select id="pm-method" value={method} onChange={(e) => setMethod(e.target.value)} className={inputCls(fe('method'))}>
                    {payable.map((m) => <option key={m.code} value={m.code}>{m.title}</option>)}
                  </select>
                </Field>
                <Field label={t.amount} htmlFor="pm-amount" error={fe('amount')}>
                  <input id="pm-amount" name="amount" type="number" min={1} step="0.01" inputMode="decimal" className={inputCls(fe('amount'))} aria-invalid={!!fe('amount')} />
                </Field>
                <Field label={t.trxId} htmlFor="pm-trx" error={fe('trx_id')}>
                  <input id="pm-trx" name="trx_id" autoComplete="off" className={inputCls(fe('trx_id'))} aria-invalid={!!fe('trx_id')} />
                </Field>
                <Field label={t.senderNumber} htmlFor="pm-sender">
                  <input id="pm-sender" name="sender" inputMode="tel" className={inputCls()} />
                </Field>
                <button type="submit" disabled={state.status === 'sending'} className="h-11 rounded-md bg-forest-800 font-semibold text-white hover:bg-forest-900 disabled:opacity-60 sm:col-span-2">{state.status === 'sending' ? t.submitting : t.submitPayment}</button>
              </form>
            </details>
          )) : null}
        </div>
      ) : null}
    </div>
  );
}
