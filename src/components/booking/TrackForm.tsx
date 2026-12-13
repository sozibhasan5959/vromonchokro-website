'use client';
import { useState } from 'react';
import { Search } from 'lucide-react';
import { Field, inputCls } from '@/components/site/fields';
import type { Dict } from '@/lib/dictionary';

export function TrackForm({ t, locale }: { t: Dict; locale: 'bn' | 'en' }) {
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form className="grid gap-4" onSubmit={async (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      setBusy(true); setErr('');
      try {
        const res = await fetch('/api/public/booking/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ invoice: f.get('invoice'), phone: f.get('phone'), locale }) });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.url) { window.location.assign(data.url); return; }
        setErr(res.status === 429 ? t.tooMany : t.trackNotFound);
      } catch { setErr(t.serverError); }
      setBusy(false);
    }}>
      {err ? <p role="alert" className="rounded-md bg-ember-50 px-4 py-3 text-sm text-ember-700">{err}</p> : null}
      <Field label={t.invoiceNo} htmlFor="tr-inv"><input id="tr-inv" name="invoice" required placeholder="VC-2612-00012" className={`${inputCls()} font-mono uppercase`} /></Field>
      <Field label={t.mobile} htmlFor="tr-phone"><input id="tr-phone" name="phone" type="tel" inputMode="tel" required placeholder="01XXXXXXXXX" className={inputCls()} /></Field>
      <button disabled={busy} className="inline-flex h-12 items-center justify-center gap-2 rounded-md bg-ember-600 font-semibold text-white hover:bg-ember-700 disabled:opacity-60"><Search aria-hidden className="size-4" />{t.find}</button>
    </form>
  );
}
