'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, MessageCircle, Phone } from 'lucide-react';
import { PdfButton } from '@/components/booking/PdfButton';
import { cn } from '@/lib/cn';
import { PlanPaper, PlanWeb, type PlanDoc } from './PlanDocument';

const TEXT = {
  bn: { agree: 'এই প্ল্যানে রাজি', change: 'কিছু বদলাতে চাই', pdf: 'PDF ডাউনলোড', busy: 'PDF তৈরি হচ্ছে', yes: 'আপনার সম্মতি পেয়েছি। আমাদের টিম বুকিং ও পেমেন্টের জন্য যোগাযোগ করবে।', ask: 'কী বদলাতে চান লিখুন', ph: 'যেমন: রিসোর্টটা সমুদ্রের আরও কাছে হলে ভালো হয়', send: 'পাঠান', sent: 'পেয়েছি। প্ল্যান ঠিক করে আবার জানাব।', fail: 'পাঠানো যায়নি। আবার চেষ্টা করুন বা ফোন করুন।', over: 'এই প্ল্যানের দামের মেয়াদ শেষ। নতুন দাম জানতে আমাদের লিখুন।', closed: 'এই প্ল্যানটি আর চালু নেই। নতুন প্ল্যানের জন্য আমাদের লিখুন।', wa: 'WhatsApp', call: 'কল করুন', booked: 'এই প্ল্যান থেকে বুকিং হয়ে গেছে।' },
  en: { agree: 'I agree with this plan', change: 'I want to change something', pdf: 'Download PDF', busy: 'Making the PDF', yes: 'We have your answer. Our team will contact you for the booking and payment.', ask: 'What would you like to change?', ph: 'e.g. A resort closer to the sea', send: 'Send', sent: 'Received. We will update the plan and get back to you.', fail: 'It could not be sent. Try again or call us.', over: 'The price in this plan has expired. Write to us for the new price.', closed: 'This plan is no longer open. Write to us for a new one.', wa: 'WhatsApp', call: 'Call', booked: 'A booking has been made from this plan.' },
};

/** The guest's page: reads the plan, saves the PDF, agrees or asks for a change. */
export function PlanGuest({ doc, token, status, expired }: { doc: PlanDoc; token: string; status: string; expired: boolean }) {
  const L = TEXT[doc.lang];
  const [st, setSt] = useState(status);
  const [ask, setAsk] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const send = (body: object) => fetch(`/api/public/plan/${token}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  useEffect(() => { void fetch(`/api/public/plan/${token}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"action":"view"}' }).catch(() => { /* only a read mark */ }); }, [token]);
  async function go(action: 'accept' | 'ask') {
    setBusy(action); setErr('');
    try {
      const r = await send(action === 'ask' ? { action, message: text } : { action });
      if (!r.ok) throw new Error();
      if (action === 'accept') setSt('accepted'); else { setMsg(L.sent); setAsk(false); setText(''); }
    } catch { setErr(L.fail); } finally { setBusy(''); }
  }
  const wa = doc.business.whatsapp.replace(/\D/g, '');
  const state = st === 'booked' ? L.booked : st === 'accepted' ? L.yes : st === 'closed' ? L.closed : expired ? L.over : '';
  return (
    <>
      <style>{'@media screen { .print-only { display: none !important; } } @page { size: A4; margin: 0; } @media print { html, body { background: #fff !important; } body * { visibility: hidden; } .print-area, .print-area * { visibility: visible; } .print-area { position: absolute; inset: 0 auto auto 0; } .inv-sheet { break-after: page; box-shadow: none !important; } * { print-color-adjust: exact; -webkit-print-color-adjust: exact; } } .inv-sheet { display: flex; flex-direction: column; background: #fff; color: #161a2e; box-sizing: border-box; overflow: hidden; font-family: "Hind Siliguri", system-ui, sans-serif; }'}</style>
      <PlanWeb doc={doc} />
      <section className="mt-5 rounded-2xl bg-white p-5 sm:p-8" aria-live="polite">
        {state ? <p className="flex items-start gap-3 text-lg font-semibold text-forest-950" data-testid="plan-state">{st === 'accepted' || st === 'booked' ? <CheckCircle2 aria-hidden className="mt-0.5 size-6 shrink-0 text-forest-800" /> : null}{state}</p> : null}
        {msg ? <p className="font-semibold text-forest-900" role="status">{msg}</p> : null}
        <div className={cn('flex flex-wrap gap-3', (state || msg) && 'mt-5')}>
          {st === 'sent' && !expired ? <button type="button" data-testid="plan-accept" disabled={!!busy} onClick={() => void go('accept')} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-ember-600 px-7 font-bold text-white hover:bg-ember-700 disabled:opacity-60 sm:w-auto">{busy === 'accept' ? <Loader2 aria-hidden className="size-5 animate-spin" /> : null}{L.agree}</button> : null}
          {st !== 'booked' ? <button type="button" data-testid="plan-change" aria-expanded={ask} onClick={() => { setAsk(!ask); setMsg(''); }} className="inline-flex min-h-12 items-center rounded-full border border-forest-800 px-6 font-semibold text-forest-900 hover:bg-forest-50">{L.change}</button> : null}
          <PdfButton label={L.pdf} busyLabel={L.busy} fileName={`${doc.planNo}.pdf`} className="inline-flex min-h-12 items-center gap-2 rounded-full border border-sand-300 px-6 font-semibold text-ink-900 hover:border-forest-700" />
        </div>
        {ask ? <form className="mt-5" onSubmit={(e) => { e.preventDefault(); void go('ask'); }}><label htmlFor="plan-ask" className="mb-1.5 block font-semibold">{L.ask}</label><textarea id="plan-ask" required minLength={3} maxLength={1500} rows={3} value={text} placeholder={L.ph} onChange={(e) => setText(e.target.value)} className="w-full rounded-xl border border-sand-300 px-4 py-3 outline-none focus:border-forest-700" /><button disabled={!!busy || text.trim().length < 3} className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-full bg-forest-900 px-6 font-semibold text-white disabled:opacity-50">{busy === 'ask' ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}{L.send}</button></form> : null}
        {err ? <p role="alert" className="mt-3 text-sm font-semibold text-ember-700">{err}</p> : null}
        <p className="mt-5 flex flex-wrap gap-x-6 gap-y-2 border-t border-sand-200 pt-4 font-semibold text-forest-900">
          {wa ? <a href={`https://wa.me/${wa}?text=${encodeURIComponent(doc.planNo)}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 hover:underline"><MessageCircle aria-hidden className="size-5" />{L.wa}</a> : null}
          {doc.business.phone ? <a href={`tel:${doc.business.phone.split(',')[0]}`} className="inline-flex items-center gap-2 hover:underline"><Phone aria-hidden className="size-5" />{L.call} {doc.business.phone.split(',')[0]}</a> : null}
        </p>
      </section>
      <PlanPaper doc={doc} preview={false} />
    </>
  );
}
