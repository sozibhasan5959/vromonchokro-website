'use client';

import { useState } from 'react';
import { Check, Copy, CreditCard, Loader2, Lock } from 'lucide-react';
import { Field, inputCls } from '@/components/site/fields';
import { Honeypot, useFormSubmit } from '@/components/site/useFormSubmit';
import type { Dict } from '@/lib/dictionary';
import { cn } from '@/lib/cn';
import { formatMoney, type Locale } from '@/lib/i18n';

type Manual = { code: string; title: string; instructions: string; details: [string, string][] };
type Props = {
  token: string; t: Dict; currencyFmt: { locale: string; currency: string };
  advance: number | null; full: number; advancePercent: number;
  online: { code: string; title: string }[];
  manual: Manual[];
};

/** Wallet colour chips (colour only, no logos). */
const CHIP: Record<string, string> = { bkash: 'bg-[#e2136e]', nagad: 'bg-[#f7941d]', rocket: 'bg-[#8c3494]', bank: 'bg-forest-700' };

/** The payment step of a website booking: pick amount, pick a method, pay. */
export function PayStep({ token, t, currencyFmt, advance, full, advancePercent, online, manual }: Props) {
  const money = (n: number) => formatMoney(n, currencyFmt.currency, currencyFmt.locale as Locale);
  const wallets = manual.filter((m) => m.code !== 'cash');
  const choices = [...wallets.map((m) => ({ key: m.code, kind: 'manual' as const, title: m.title })), ...online.map((g) => ({ key: g.code, kind: 'online' as const, title: g.title }))];
  const [plan, setPlan] = useState<'advance' | 'full'>(advance ? 'advance' : 'full');
  const [method, setMethod] = useState(choices[0]?.key || '');
  const amount = plan === 'advance' && advance ? advance : full;
  const [sent, setSent] = useState('');
  const [trx, setTrx] = useState('');
  const [sender, setSender] = useState('');
  const [copied, setCopied] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const { state, submit } = useFormSubmit(`/api/public/booking/${token}/payment`);
  const choice = choices.find((c) => c.key === method);
  const wallet = wallets.find((w) => w.code === method);
  const tx = t as Record<string, string>;
  const fieldErr = (k: string) => (state.fields?.[k] ? tx[state.fields[k]] || t.required : undefined);

  async function payOnline() {
    setBusy(true); setErr('');
    try {
      const res = await fetch('/api/public/pay/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, method, plan }) });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.url) { window.location.assign(data.url); return; }
      setErr(tx[data.error] || (data.error && data.error !== 'formError' ? data.error : t.serverError));
    } catch { setErr(t.serverError); }
    setBusy(false);
  }

  async function payManual(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = await submit(e.currentTarget, { method, amount: sent || amount, trx_id: trx, sender });
    if (data?.url) window.location.assign(String(data.url));
  }

  if (!choices.length) return <p className="rounded-xl bg-sand-100 p-4 text-ink-700">{t.payNoMethods}</p>;
  const sending = state.status === 'sending' || (state.status === 'done' && !!state.data?.url);
  const formErr = state.status === 'error' ? (state.error === 'tooMany' ? t.tooMany : state.error === 'trxUsed' ? t.trxUsed : state.error === 'roomTaken' ? t.roomTaken : state.error === 'formError' ? t.formError : t.serverError) : '';

  return (
    <div className="space-y-7" data-testid="pay-step">
      {advance ? (
        <fieldset>
          <legend className="mb-2.5 text-sm font-semibold text-ink-700">{t.payHowMuch}</legend>
          <div className="grid grid-cols-2 gap-2.5" role="radiogroup">
            {([['advance', t.payAdvanceLabel.replace('{pct}', String(advancePercent)), advance], ['full', t.payFullLabel, full]] as const).map(([k, l, v]) => (
              <label key={k} className={cn('cursor-pointer rounded-xl border-2 px-4 py-3 transition', plan === k ? 'border-forest-800 bg-forest-50' : 'border-sand-200 hover:border-sand-300')}>
                <input type="radio" name="plan" value={k} checked={plan === k} onChange={() => { setPlan(k); setSent(''); }} className="sr-only" />
                <span className="flex items-center justify-between gap-2 text-sm text-ink-500">{l}<span className={cn('grid size-4 place-items-center rounded-full border-2', plan === k ? 'border-forest-800 bg-forest-800' : 'border-sand-300')} /></span>
                <span className="mt-0.5 block font-display text-xl font-bold tabular-nums text-forest-950">{money(Number(v))}</span>
              </label>
            ))}
          </div>
          {plan === 'advance' ? <p className="mt-2 text-xs text-ink-500">{t.payRestLater.replace('{amount}', money(full - advance))}</p> : null}
        </fieldset>
      ) : null}

      <fieldset>
        <legend className="mb-2.5 text-sm font-semibold text-ink-700">{t.payHowTo}</legend>
        <div className="grid gap-2 sm:grid-cols-2" role="radiogroup">
          {choices.map((c) => (
            <label key={c.key} className={cn('flex cursor-pointer items-center gap-3 rounded-xl border-2 px-3 py-2.5 transition', method === c.key ? 'border-forest-800 bg-forest-50' : 'border-sand-200 hover:border-sand-300')} data-testid={`pay-method-${c.key}`}>
              <input type="radio" name="pay_method" value={c.key} checked={method === c.key} onChange={() => { setMethod(c.key); setErr(''); }} className="sr-only" />
              {c.kind === 'online'
                ? <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-forest-900 text-white"><CreditCard aria-hidden className="size-4" /></span>
                : <span className={cn('grid size-9 shrink-0 place-items-center rounded-lg text-[11px] font-bold uppercase text-white', CHIP[c.key] || 'bg-forest-700')}>{c.title.slice(0, 2)}</span>}
              <span className="min-w-0 flex-1"><span className="block truncate font-semibold text-ink-900">{c.kind === 'online' ? t.payCardOnline : c.title}</span>{c.kind === 'online' ? <span className="block truncate text-xs text-ink-500">{c.title}</span> : null}</span>
              <span className={cn('grid size-5 shrink-0 place-items-center rounded-full border-2', method === c.key ? 'border-forest-800 bg-forest-800' : 'border-sand-300')}>{method === c.key ? <Check aria-hidden className="size-3 text-white" /> : null}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {choice?.kind === 'online' ? (
        <div>
          <p className="text-sm text-ink-500">{t.payOnlineHint}</p>
          {err ? <p role="alert" className="mt-3 rounded-md bg-ember-50 px-4 py-3 text-sm text-ember-700">{err}</p> : null}
          <button type="button" onClick={payOnline} disabled={busy} data-testid="pay-online" className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-ember-600 font-semibold text-white transition-colors hover:bg-ember-700 disabled:opacity-70">
            {busy ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Lock aria-hidden className="size-4" />}{t.payGoOnline.replace('{amount}', money(amount))}
          </button>
        </div>
      ) : wallet ? (
        <form noValidate onSubmit={payManual} className="relative space-y-4" data-testid="pay-manual">
          <Honeypot />
          <div className="rounded-xl border border-sand-200 bg-sand-50 p-4">
            <p className="text-sm text-ink-700">{wallet.instructions || t.paySendTo.replace('{method}', wallet.title)}</p>
            <ul className="mt-3 space-y-2">
              {wallet.details.map(([k, v]) => (
                <li key={k} className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 ring-1 ring-sand-200">
                  <span className="min-w-0"><span className="block text-xs text-ink-500">{k}</span><b className="select-all font-mono text-base text-ink-900">{v}</b></span>
                  {/\d{4}/.test(v) ? <button type="button" onClick={async () => { await navigator.clipboard?.writeText(v).catch(() => {}); setCopied(v); setTimeout(() => setCopied(''), 1500); }} className="inline-flex shrink-0 items-center gap-1 rounded-md border border-sand-300 px-2.5 py-1 text-xs font-semibold text-forest-900">
                    {copied === v ? <Check aria-hidden className="size-3.5" /> : <Copy aria-hidden className="size-3.5" />}{copied === v ? t.copied : t.copy}
                  </button> : null}
                </li>
              ))}
              <li className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 ring-1 ring-sand-200"><span className="text-xs text-ink-500">{t.amountSent}</span><b className="font-display text-lg tabular-nums text-forest-950">{money(amount)}</b></li>
            </ul>
          </div>
          {formErr ? <p role="alert" className="rounded-md bg-ember-50 px-4 py-3 text-sm text-ember-700">{formErr}</p> : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t.trxId} htmlFor="pay-trx" error={fieldErr('trx_id')}>
              <input id="pay-trx" value={trx} onChange={(e) => setTrx(e.target.value.toUpperCase().replace(/\s/g, ''))} autoComplete="off" placeholder="8N7A6B5C4D" className={`${inputCls(fieldErr('trx_id'))} font-mono`} aria-invalid={!!fieldErr('trx_id')} required />
            </Field>
            <Field label={t.senderNumber} htmlFor="pay-sender">
              <input id="pay-sender" inputMode="tel" value={sender} onChange={(e) => setSender(e.target.value)} placeholder="01XXXXXXXXX" className={inputCls()} />
            </Field>
            <details className="text-sm sm:col-span-2" open={!!fieldErr('amount')}>
              <summary className="cursor-pointer text-ink-500">{t.amountSent}: {money(Number(sent) || amount)}</summary>
              <input id="pay-amount" aria-label={t.amountSent} inputMode="decimal" value={sent} placeholder={String(amount)} onChange={(e) => setSent(e.target.value.replace(/[^\d.]/g, ''))} className={`${inputCls(fieldErr('amount'))} mt-2 max-w-48`} />
            </details>
          </div>
          <button type="submit" disabled={sending || trx.length < 4} data-testid="pay-submit" className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-ember-600 font-semibold text-white transition-colors hover:bg-ember-700 disabled:opacity-60">
            {sending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Check aria-hidden className="size-5" />}{t.paySubmit}
          </button>
          <p className="text-xs text-ink-500">{t.payVerifyNote}</p>
        </form>
      ) : null}
    </div>
  );
}
