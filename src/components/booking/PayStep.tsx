'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, Check, Copy, CreditCard, FileText, ImageUp, Loader2, Lock, ShieldCheck, X } from 'lucide-react';
import { Field, inputCls } from '@/components/site/fields';
import { Honeypot } from '@/components/site/useFormSubmit';
import type { Dict } from '@/lib/dictionary';
import { cn } from '@/lib/cn';
import { digits, formatMoney, type Locale } from '@/lib/i18n';

type Manual = { code: string; title: string; instructions: string; details: [string, string][] };
type Props = {
  token: string; t: Dict; currencyFmt: { locale: string; currency: string };
  /** Suggested advance (a quick button only), and what is still to pay. `open`: no price yet, any amount is fine. */
  advance: number | null; full: number; advancePercent: number; open?: boolean;
  /** Smallest payment taken now, and the rule behind it in % (0 = any amount, 100 = tickets: the full price). */
  min: number; minPercent: number;
  online: { code: string; title: string }[];
  manual: Manual[];
};

/** Wallet colours (colour only, no logos). */
const TONE: Record<string, { chip: string; ring: string; soft: string }> = {
  bkash: { chip: 'bg-[#e2136e]', ring: 'border-[#e2136e] bg-[#fdf0f6]', soft: 'from-[#e2136e] to-[#b30d57]' },
  nagad: { chip: 'bg-[#f05a22]', ring: 'border-[#f05a22] bg-[#fff4ee]', soft: 'from-[#f05a22] to-[#c8400f]' },
  rocket: { chip: 'bg-[#8c3494]', ring: 'border-[#8c3494] bg-[#f8f0f9]', soft: 'from-[#8c3494] to-[#64206b]' },
};
const BASE = { chip: 'bg-forest-800', ring: 'border-forest-800 bg-forest-50', soft: 'from-forest-800 to-forest-950' };
/** Bengali keyboards type Bengali digits. */
const latin = (v: string) => v.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
const SHOT_TYPES = 'image/jpeg,image/png,image/webp,application/pdf';

function Head({ n, title, hint }: { n: string; title: string; hint?: string }) {
  return (
    <div className="mb-3 flex items-start gap-3">
      <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-forest-900 text-sm font-bold text-white">{n}</span>
      <div><h2 className="text-lg font-bold leading-7 text-forest-950">{title}</h2>{hint ? <p className="text-sm text-ink-500">{hint}</p> : null}</div>
    </div>
  );
}

/**
 * The payment step of a booking: the guest types how much to pay, picks a method, and either goes to the secure card page
 * or sends the money and shows it with a screenshot or the transaction ID.
 */
export function PayStep({ token, t, currencyFmt, advance, full, advancePercent, open, min, minPercent, online, manual }: Props) {
  const router = useRouter();
  const locale = currencyFmt.locale as Locale;
  const money = (n: number) => formatMoney(n, currencyFmt.currency, locale);
  const num = (s: string) => digits(s, locale);
  const wallets = manual.filter((m) => m.code !== 'cash');
  const choices = [...wallets.map((m) => ({ key: m.code, kind: 'manual' as const, title: m.title })), ...online.map((g) => ({ key: g.code, kind: 'online' as const, title: g.title }))];
  const [method, setMethod] = useState(choices[0]?.key || '');
  const [amount, setAmount] = useState(full > 0 && min >= full ? String(full) : '');
  const [trx, setTrx] = useState('');
  const [sender, setSender] = useState('');
  const [shot, setShot] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [drag, setDrag] = useState(false);
  const [copied, setCopied] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const openedAt = useRef(0);
  const file = useRef<HTMLInputElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const shotRef = useRef<HTMLButtonElement>(null);
  const choice = choices.find((c) => c.key === method);
  const wallet = wallets.find((w) => w.code === method);
  const tone = TONE[method] || BASE;
  const tx = t as Record<string, string>;
  const pay = Number(amount) || 0;
  const over = !open && full > 0 && pay > full;
  const fullOnly = !open && full > 0 && min >= full;
  const fe = (k: string) => (fields[k] ? (tx[fields[k]] || t.required).replace('{amount}', money(min)) : undefined);
  const bank = /bank/i.test(method);

  useEffect(() => { openedAt.current = Date.now(); }, []);
  useEffect(() => {
    if (!shot || !shot.type.startsWith('image/')) { setPreview(''); return; }
    const u = URL.createObjectURL(shot);
    setPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [shot]);

  const quick = open || full <= 0 ? [] : [
    fullOnly ? null : min > 10 ? { l: num(t.payAdvanceLabel.replace('{pct}', String(minPercent))), v: min } : advance ? { l: num(t.payAdvanceLabel.replace('{pct}', String(advancePercent))), v: advance } : null,
    !fullOnly && Math.ceil(full / 2) > min && (min > 10 || Math.ceil(full / 2) !== advance) ? { l: t.payHalf, v: Math.ceil(full / 2) } : null,
    { l: t.payFullLabel, v: full },
  ].filter((x): x is { l: string; v: number } => !!x);

  function setPay(v: string) { setAmount(latin(v).replace(/[^\d.]/g, '').slice(0, 10)); setFields((f) => ({ ...f, amount: '' })); }
  function takeShot(f: File | undefined | null) {
    if (!f) return;
    if (f.size > 10 * 1048576) { setFields((x) => ({ ...x, proof: 'docTooLarge' })); return; }
    if (!SHOT_TYPES.includes(f.type || '-')) { setFields((x) => ({ ...x, proof: 'docBadType' })); return; }
    setShot(f); setFields((x) => ({ ...x, proof: '' }));
  }
  function amountOk() {
    if (pay >= min) return true;
    setFields((f) => ({ ...f, amount: pay > 0 && min > 10 ? 'payAmountMin' : 'payAmountErr' }));
    amountRef.current?.focus();
    return false;
  }

  async function payOnline() {
    if (!amountOk() || over) { amountRef.current?.focus(); return; }
    setBusy(true); setErr('');
    try {
      const res = await fetch('/api/public/pay/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, method, amount: pay }) });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.url) { window.location.assign(data.url); return; }
      setErr(tx[data.error] || (data.error && data.error !== 'formError' ? data.error : t.serverError));
    } catch { setErr(t.serverError); }
    setBusy(false);
  }

  async function payManual(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErr('');
    if (!amountOk() || over) { amountRef.current?.focus(); return; }
    const missing: Record<string, string> = {
      ...(/^[A-Z0-9][A-Z0-9./_-]{5,59}$/.test(trx) ? {} : { trx_id: 'trxNeeded' }), ...(sender.trim().length < (bank ? 4 : 11) ? { sender: 'senderNeeded' } : {}), ...(shot ? {} : { proof: 'payProofErr' }),
    };
    if (Object.keys(missing).length) {
      setFields(missing);
      if (missing.trx_id) document.getElementById('pay-trx')?.focus(); else if (missing.sender) document.getElementById('pay-sender')?.focus(); else shotRef.current?.focus();
      return;
    }
    const fd = new FormData();
    fd.set('method', method); fd.set('amount', String(pay)); fd.set('trx_id', trx); fd.set('sender', sender);
    fd.set('website', String(new FormData(e.currentTarget).get('website') || '')); fd.set('t', String(openedAt.current));
    if (shot) fd.set('proof', shot);
    setBusy(true); setFields({});
    try {
      const res = await fetch(`/api/public/booking/${token}/payment`, { method: 'POST', body: fd });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.url) { router.push(String(data.url)); router.refresh(); return; }
      if (data.fields) setFields(data.fields);
      setErr(res.status === 429 ? t.tooMany : data.error === 'formError' ? t.formError : tx[data.error] || t.serverError);
    } catch { setErr(t.serverError); }
    setBusy(false);
  }

  if (!choices.length) return <p className="rounded-xl bg-sand-100 p-4 text-ink-700">{t.payNoMethods}</p>;

  return (
    <div className="space-y-8" data-testid="pay-step">
      {/* 1. Amount */}
      <section>
        <Head n={num('1')} title={t.payAmountLabel} hint={open ? t.payOpenHint : fullOnly ? t.payFullHint : min > 10 ? num(t.payMinHint.replace('{pct}', String(minPercent))).replace('{amount}', money(min)) : t.payAmountHint} />
        <div className={cn('flex items-center gap-2 rounded-2xl border-2 bg-white px-4 transition focus-within:border-forest-800 focus-within:shadow-[0_0_0_4px_rgba(39,44,87,.1)]', fields.amount || over ? 'border-ember-600' : 'border-sand-300')}>
          <span aria-hidden className="font-display text-3xl font-bold text-ink-300">৳</span>
          <input id="pay-amount" ref={amountRef} aria-label={t.payAmountLabel} aria-invalid={!!fields.amount || over} aria-describedby="pay-amount-note" inputMode="decimal" autoComplete="off" value={amount} readOnly={fullOnly} onChange={(e) => setPay(e.target.value)} placeholder={t.payAmountPh}
            className="h-16 w-full min-w-0 bg-transparent font-display text-3xl font-bold tabular-nums text-forest-950 outline-none placeholder:font-sans placeholder:text-lg placeholder:font-normal placeholder:text-ink-300" />
          {amount && !fullOnly ? <button type="button" aria-label={t.remove} onClick={() => { setPay(''); amountRef.current?.focus(); }} className="grid size-8 shrink-0 place-items-center rounded-full text-ink-500 hover:bg-sand-100"><X aria-hidden className="size-4" /></button> : null}
        </div>
        {quick.length && !fullOnly ? (
          <div className="mt-2.5 flex flex-wrap gap-2" data-testid="pay-quick">
            {quick.map((x) => (
              <button key={x.l} type="button" onClick={() => setPay(String(x.v))} aria-pressed={pay === x.v}
                className={cn('rounded-full px-3.5 py-1.5 text-sm font-semibold ring-1 transition', pay === x.v ? 'bg-forest-800 text-white ring-forest-800' : 'bg-white text-ink-700 ring-sand-300 hover:ring-forest-600')}>
                {x.l} <span className="tabular-nums opacity-75">{money(x.v)}</span>
              </button>
            ))}
          </div>
        ) : null}
        <div id="pay-amount-note" aria-live="polite">
          {fields.amount ? <p role="alert" className="mt-2 text-sm font-medium text-ember-700">{fe('amount')}</p> : null}
          {over ? <p className="mt-2 text-sm font-medium text-ember-700">{t.payAmountOver.replace('{amount}', money(full))}</p> : null}
          {pay > 0 && !over && !open && full > 0 ? (
            <div className="mt-3">
              <div className="h-1.5 overflow-hidden rounded-full bg-sand-200"><div className="h-full rounded-full bg-forest-700 transition-[width] duration-300" style={{ width: `${Math.max(2, Math.min(100, (pay / full) * 100))}%` }} /></div>
              <p className="mt-1.5 flex justify-between text-sm text-ink-500"><span>{t.payNowTotal} <b className="tabular-nums text-forest-950">{money(pay)}</b></span><span data-testid="pay-left">{t.payLeft} <b className="tabular-nums text-forest-950">{money(full - pay) || '৳0'}</b></span></p>
            </div>
          ) : null}
        </div>
      </section>

      {/* 2. Method */}
      <section>
        <Head n={num('2')} title={t.payHowTo} />
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))]" role="radiogroup" aria-label={t.payHowTo}>
          {choices.map((c) => {
            const on = method === c.key;
            const tn = TONE[c.key] || BASE;
            return (
              <label key={c.key} data-testid={`pay-method-${c.key}`} className={cn('relative flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 px-2 py-4 text-center transition has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ember-600', on ? tn.ring : 'border-sand-200 bg-white hover:border-sand-300')}>
                <input type="radio" name="pay_method" value={c.key} checked={on} onChange={() => { setMethod(c.key); setErr(''); }} className="sr-only" />
                <span className={cn('grid size-11 place-items-center rounded-xl text-sm font-extrabold text-white shadow-sm', c.kind === 'online' ? 'bg-forest-900' : tn.chip)}>{c.kind === 'online' ? <CreditCard aria-hidden className="size-5" /> : c.title.slice(0, 2)}</span>
                <span className="max-w-full"><span className="block truncate text-sm font-bold text-ink-900">{c.kind === 'online' ? t.payCardOnline : c.title}</span>{c.kind === 'online' ? <span className="block truncate text-xs text-ink-500">{c.title}</span> : null}</span>
                {on ? <span className={cn('absolute right-2 top-2 grid size-5 place-items-center rounded-full text-white', tn.chip)}><Check aria-hidden className="size-3" strokeWidth={3} /></span> : null}
              </label>
            );
          })}
        </div>
      </section>

      {/* 3. Pay */}
      {choice?.kind === 'online' ? (
        <section>
          <p className="flex items-start gap-2 rounded-xl bg-forest-50 px-4 py-3 text-sm text-ink-700"><ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-forest-700" />{t.payOnlineHint}</p>
          {err ? <p role="alert" className="mt-3 rounded-xl bg-ember-50 px-4 py-3 text-sm text-ember-700">{err}</p> : null}
          <button type="button" onClick={payOnline} disabled={busy} data-testid="pay-online" className="mt-4 inline-flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-ember-600 text-lg font-bold text-white shadow-lg shadow-ember-600/25 transition hover:bg-ember-700 disabled:opacity-70">
            {busy ? <Loader2 aria-hidden className="size-5 animate-spin" /> : <Lock aria-hidden className="size-4" />}{pay ? t.payGoOnline.replace('{amount}', money(pay)) : t.payNow}
          </button>
        </section>
      ) : wallet ? (
        <form noValidate onSubmit={payManual} className="relative space-y-8" data-testid="pay-manual">
          <Honeypot />
          <section>
            <Head n={num('3')} title={pay ? t.paySendTitle.replace('{amount}', money(pay)) : wallet.title} hint={wallet.instructions || t.paySendTo.replace('{method}', wallet.title)} />
            <div className={cn('overflow-hidden rounded-2xl bg-gradient-to-br text-white shadow-[0_18px_40px_-22px_rgba(18,21,48,.6)]', tone.soft)}>
              <ul className="divide-y divide-white/15">
                {wallet.details.map(([k, v]) => {
                  const isNo = /\d{4}/.test(v);
                  return (
                    <li key={k} className="flex items-center justify-between gap-3 px-5 py-3.5">
                      <span className="min-w-0"><span className="block text-xs text-white/75">{k}</span><b className={cn('block select-all break-words', isNo ? 'text-2xl tabular-nums tracking-wide' : 'text-base')}>{v}</b></span>
                      {isNo ? (
                        <button type="button" onClick={async () => { await navigator.clipboard?.writeText(v).catch(() => {}); setCopied(v); setTimeout(() => setCopied(''), 1500); }} className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-bold text-ink-900 transition hover:bg-white/90">
                          {copied === v ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}{copied === v ? t.copied : t.copy}
                        </button>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>

          <section>
            <Head n={num('4')} title={t.payProofTitle} hint={t.payProofHint} />
            <div className="mb-4 grid gap-3 sm:grid-cols-2">
              <Field label={t.trxOptional} htmlFor="pay-trx" error={fe('trx_id')}>
                <input id="pay-trx" value={trx} onChange={(e) => { setTrx(latin(e.target.value).toUpperCase().replace(/[^A-Z0-9./_-]/g, '')); setFields((f) => ({ ...f, trx_id: '' })); }} autoComplete="off" placeholder="8N7A6B5C4D" className={`${inputCls(fe('trx_id'))} font-mono`} aria-invalid={!!fe('trx_id')} />
              </Field>
              <Field label={bank ? t.senderBank : t.senderOptional} htmlFor="pay-sender" error={fe('sender')}>
                <input id="pay-sender" inputMode={bank ? 'text' : 'tel'} value={sender} onChange={(e) => { setSender(latin(e.target.value)); setFields((f) => ({ ...f, sender: '' })); }} placeholder={bank ? '' : '01XXXXXXXXX'} className={inputCls(fe('sender'))} aria-invalid={!!fe('sender')} />
              </Field>
            </div>
            <input ref={file} type="file" accept={SHOT_TYPES} className="sr-only" tabIndex={-1} aria-label={t.payShotAdd} data-testid="pay-shot" onChange={(e) => { takeShot(e.target.files?.[0]); e.target.value = ''; }} />
            {shot ? (
              <div className="flex items-center gap-4 rounded-2xl border-2 border-forest-700 bg-forest-50 p-3" data-testid="pay-shot-chosen">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {preview ? <img src={preview} alt="" className="size-20 shrink-0 rounded-xl object-cover ring-1 ring-black/10" /> : <span className="grid size-20 shrink-0 place-items-center rounded-xl bg-white text-forest-700"><FileText aria-hidden className="size-8" /></span>}
                <div className="min-w-0 flex-1"><p className="flex items-center gap-1.5 font-semibold text-forest-900"><Check aria-hidden className="size-4 shrink-0" /><span className="truncate">{shot.name}</span></p>
                  <button type="button" onClick={() => file.current?.click()} className="mt-1 text-sm font-semibold text-forest-800 underline underline-offset-2">{t.payShotChange}</button></div>
                <button type="button" aria-label={t.remove} onClick={() => setShot(null)} className="grid size-9 shrink-0 place-items-center rounded-full text-ink-500 hover:bg-white"><X aria-hidden className="size-4" /></button>
              </div>
            ) : (
              <button type="button" ref={shotRef} aria-invalid={!!fields.proof} onClick={() => file.current?.click()} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); takeShot(e.dataTransfer.files?.[0]); }}
                className={cn('flex w-full items-center gap-4 rounded-2xl border-2 border-dashed px-5 py-5 text-left transition', drag ? 'border-forest-800 bg-forest-50' : fields.proof ? 'border-ember-600 bg-ember-50' : 'border-sand-300 bg-sand-50 hover:border-forest-600 hover:bg-forest-50')}>
                <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-white text-forest-800 shadow-sm ring-1 ring-sand-200"><ImageUp aria-hidden className="size-6" /></span>
                <span><b className="block text-forest-950">{t.payShotAdd}</b><span className="text-sm text-ink-500">{t.payShotHint}</span></span>
              </button>
            )}
            {fe('proof') ? <p role="alert" className="mt-2 text-sm font-medium text-ember-700" data-testid="pay-proof-error">{fe('proof')}</p> : null}
            <p className="mt-4 flex items-start gap-2 text-sm text-ink-700"><ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-forest-700" />{t.payMatchNote}</p>
          </section>

          <div>
            {err ? <p role="alert" className="mb-3 flex items-start gap-2 rounded-xl bg-ember-50 px-4 py-3 text-sm text-ember-700"><AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />{err}</p> : null}
            <button type="submit" disabled={busy} data-testid="pay-submit" className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-ember-600 text-lg font-bold text-white shadow-lg shadow-ember-600/25 transition hover:bg-ember-700 disabled:opacity-70">
              {busy ? <Loader2 aria-hidden className="size-5 animate-spin" /> : <Check aria-hidden className="size-5" />}{t.paySubmit}{pay && !busy ? <span className="tabular-nums opacity-85">· {money(pay)}</span> : null}
            </button>
            <p className="mt-3 text-center text-sm text-ink-500">{t.payVerifyNote}</p>
          </div>
        </form>
      ) : null}
    </div>
  );
}
