import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { CalendarDays, ChevronDown, Check, CheckCircle2, Clock3, FileText, MapPin, MessageCircle, Phone, Users, XCircle } from 'lucide-react';
import { ctx } from '@/lib/page';
import { formatMoney, lp } from '@/lib/i18n';
import { bookingItem, bookingPayments, getBookingByToken, invoiceTotals, bookingRoomLines } from '@/lib/server/bookings';
import { publicMethods } from '@/lib/server/payments';
import { payable, payableOnline, paySettings } from '@/lib/server/booking-pay';
import { invoiceVisible } from '@/lib/server/booking-stay';
import { invoiceDefaults, loadInvoiceData, loadTripDetails } from '@/lib/server/invoice';
import { Invoice, InvoiceStyles, TripSheet, hasTripInfo, fmtDay, isDayTrip, nights, type Template } from '@/components/invoice/Invoice';
import { PayStep } from '@/components/booking/PayStep';
import { PrintButton } from '@/components/booking/PrintButton';
import { PdfButton } from '@/components/booking/PdfButton';
import { cn } from '@/lib/cn';
import { queryOne } from '@/lib/db';
import { PROOF_KEY, checklistFor, listDocs } from '@/lib/server/documents';
import { DocumentUploader } from '@/components/booking/DocumentUploader';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Booking', robots: { index: false, follow: false } };

type Props = { params: Promise<{ locale: string; token: string }>; searchParams: Promise<{ new?: string; pay?: string }> };

export default async function BookingPage({ params, searchParams }: Props) {
  const { locale, t, settings } = await ctx(params);
  const { token } = await params;
  const sp = await searchParams;
  const b = await getBookingByToken(token);
  if (!b) notFound();
  // Not paid yet: the guest finishes the payment step first.
  if (Number(b.awaiting_payment) === 1 && b.status === 'pending') redirect(lp(locale, `/booking/${token}/pay${sp.pay ? `?pay=${encodeURIComponent(sp.pay)}` : ''}`));
  const biz = settings.business || {};
  const [item, payments, methods, defaults] = await Promise.all([bookingItem(b, locale), bookingPayments(b.id, true), publicMethods(locale), invoiceDefaults()]);
  const [invData, trip, docItems, docs] = await Promise.all([loadInvoiceData(b, locale), loadTripDetails(b, locale), checklistFor(b).catch(() => []), listDocs(b.id).then((x) => x.filter((d) => d.item_key !== PROOF_KEY)).catch(() => [])]);
  const tot = invoiceTotals(b, await bookingRoomLines(b, locale));
  const cur = b.currency || 'BDT';
  const m = (n: number) => formatMoney(n, cur, locale);
  const ps = paySettings(settings.booking);
  const [amounts, canOnline] = await Promise.all([payable(b, ps), payableOnline(b, ps)]);
  const online = canOnline ? methods.filter((x) => x.kind === 'online') : [];
  const manual = methods.filter((x) => x.kind === 'manual');
  const n = nights(b.check_in, b.check_out);
  const st = b.status as string;
  const holdLive = !!b.hold_expires_at && (await queryOne<{ live: number }>('SELECT ? > NOW() AS live', [b.hold_expires_at]))?.live === 1;

  // Full amount in and checked, nothing waiting: "payment successful". The invoice follows when staff release it.
  const waiting = payments.some((p) => p.status === 'pending');
  const paidFull = st !== 'cancelled' && tot.total > 0 && tot.due <= 0 && !waiting;
  const invoice = invoiceVisible(b);
  const last = await queryOne<{ status: string; amount: string; trx_id: string | null; method: string }>('SELECT status, amount, trx_id, method FROM booking_payments WHERE booking_id = ? ORDER BY id DESC LIMIT 1', [b.id]);
  const rejected = last?.status === 'rejected' && !paidFull ? last : null;
  // Right after submitting a payment the guest gets the thank-you page only: no invoice, no payment form.
  const thanks = !!(sp.new || sp.pay === 'success') && st === 'pending' && !paidFull && !rejected;
  const steps = [
    { key: 'received', label: locale === 'en' ? 'Received' : 'গৃহীত', done: true },
    { key: 'confirmed', label: t.st_confirmed, done: ['confirmed', 'completed'].includes(st) },
    { key: 'paid', label: t.ps_paid, done: b.payment_status === 'paid' },
    { key: 'done', label: t.st_completed, done: st === 'completed' },
  ];
  const statusTone = st === 'cancelled' ? 'bg-ink-100 text-ink-700' : st === 'pending' ? 'bg-amber-100 text-amber-800' : 'bg-forest-100 text-forest-800';
  const verifying = b.payment_status === 'unpaid' && payments.some((p) => p.status === 'pending');
  const payTone = verifying ? 'bg-amber-100 text-amber-800' : b.payment_status === 'paid' ? 'bg-forest-100 text-forest-800' : b.payment_status === 'partial' ? 'bg-river-100 text-river-800' : 'bg-ember-50 text-ember-700';
  const wa = `https://wa.me/${biz.whatsapp}?text=${encodeURIComponent(`${t.invoiceNo}: ${b.invoice_no}`)}`;

  return (
    <div className="bg-sand-50 pb-20">
      <InvoiceStyles paper={defaults.paper} screenScale={false} />
      <style>{'@media screen { .print-only { display: none !important; } }'}</style>

      <div className="no-print container-x max-w-4xl pt-8 sm:pt-12">
        {sp.pay === 'success' && !thanks && !paidFull ? <p role="status" className="mb-5 flex items-center gap-2 rounded-xl bg-forest-800 px-5 py-4 font-semibold text-white"><CheckCircle2 aria-hidden className="size-5" />{t.paySuccess}</p> : null}
        {sp.pay === 'failed' ? <p role="alert" className="mb-5 rounded-xl bg-ember-600 px-5 py-4 font-semibold text-white">{t.payFailed}</p> : null}
        {sp.pay === 'cancelled' ? <p role="status" className="mb-5 rounded-xl bg-sand-200 px-5 py-4 font-semibold text-ink-900">{t.payCancelled}</p> : null}

        {thanks || paidFull ? (
          <section className="relative overflow-hidden rounded-3xl bg-forest-900 px-6 py-10 text-center text-white sm:px-12" data-testid={paidFull ? 'paid-full' : 'thanks'}>
            <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-white/5" />
            <div aria-hidden className="pointer-events-none absolute -bottom-24 -left-10 size-72 rounded-full bg-white/5" />
            <span className="relative mx-auto grid size-16 place-items-center rounded-full bg-white text-forest-800 shadow-lg"><Check aria-hidden className="size-9" strokeWidth={3} /></span>
            <h1 className="relative mt-5 font-display text-3xl font-bold sm:text-4xl" data-testid="thank-you">{paidFull ? t.payDoneTitle : t.thankYouTitle.replace('{name}', b.name.split(' ')[0])}</h1>
            <p className="relative mx-auto mt-3 max-w-xl text-lg text-white/85">{paidFull ? t.payDoneText : waiting || sp.pay === 'success' ? t.thankYouPaidText : t.thankYouText}</p>
            <p className="relative mt-6 inline-flex flex-wrap items-center justify-center gap-2 rounded-full bg-white/10 px-5 py-2 text-sm">
              {t.invoiceNo}: <b className="font-mono text-base tracking-wide" data-testid="invoice-no">{b.invoice_no}</b>
            </p>
            {thanks ? (
              <div className="relative mt-6"><Link href={lp(locale, `/booking/${b.token}`)} className="inline-flex items-center rounded-xl bg-white px-6 py-3 font-bold text-forest-900 transition hover:bg-sand-100" data-testid="see-status">{t.seeBooking}</Link>
                <p className="mx-auto mt-4 max-w-lg text-sm text-white/70">{t.saveThisPage}</p></div>
            ) : invoice ? null : <p className="relative mx-auto mt-4 max-w-lg text-sm text-white/75" data-testid="invoice-soon">{t.invoiceSoon}</p>}
          </section>
        ) : (
          <h1 className="font-display text-3xl font-bold text-forest-950">{t.yourBooking} <span className="font-mono text-2xl text-ink-500" data-testid="invoice-no">{b.invoice_no}</span></h1>
        )}

        {invoice ? (
          <section className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white p-5 shadow-[0_18px_40px_-24px_rgba(18,21,48,.4)] ring-1 ring-forest-200 sm:p-6" data-testid="invoice-ready">
            <div className="flex items-center gap-3"><span className="grid size-11 place-items-center rounded-xl bg-forest-50 text-forest-800"><FileText aria-hidden className="size-6" /></span>
              <div><p className="text-lg font-bold text-forest-950">{t.invoiceReady}</p><p className="font-mono text-sm text-ink-500">{b.invoice_no}</p></div></div>
            <div className="flex flex-wrap gap-2">
              <PdfButton label={t.downloadPdf} busyLabel={t.makingPdf} errorText={t.pdfFailed} fileName={`${b.invoice_no}.pdf`} />
              <PrintButton label={t.printInvoice} />
            </div>
            <p className="w-full text-xs text-ink-500">{t.downloadNote}{hasTripInfo(trip) ? ` ${t.tripPdfNote}` : ''}</p>
          </section>
        ) : null}

        {st === 'confirmed' && !paidFull ? (
          <section role="status" className="mt-6 flex items-start gap-3 rounded-2xl bg-forest-800 p-5 text-white" data-testid="booking-confirmed">
            <CheckCircle2 aria-hidden className="mt-0.5 size-6 shrink-0" />
            <div><p className="text-lg font-bold">{t.bookingConfirmedTitle}</p><p className="mt-0.5 text-white/85">{amounts ? t.bookingConfirmedText : t.thankYouNext}</p></div>
          </section>
        ) : null}
        {rejected && !waiting ? (
          <section role="alert" className="mt-6 rounded-2xl border border-ember-200 bg-ember-50 p-5" data-testid="payment-rejected">
            <p className="font-bold text-ember-800">{t.payRejectedTitle}</p>
            <p className="mt-1 text-ink-700">{t.payRejectedText.replace('{amount}', m(Number(rejected.amount))).replace('{trx}', rejected.trx_id || rejected.method)}</p>
          </section>
        ) : null}

        {b.room_id && st === 'pending' && !waiting && !Number(b.paid_amount) && b.sheet_status !== 'conflict' ? (
          <section role="status" className="mt-6 flex items-start gap-3 rounded-2xl border border-river-200 bg-river-50 p-5" data-testid="stay-hold">
            <Clock3 aria-hidden className="mt-0.5 size-6 shrink-0 text-river-700" />
            <p className="font-semibold text-ink-900">{holdLive ? t.stayHeld.replace('{time}', String(b.hold_expires_at).slice(11, 16)) : t.stayHoldExpired}</p>
          </section>
        ) : null}
        {b.room_id && b.sheet_status === 'conflict' && st !== 'cancelled' ? (
          <section role="alert" className="mt-6 rounded-2xl border border-ember-200 bg-ember-50 p-5 font-semibold text-ember-800" data-testid="stay-conflict">{t.stayConflict}</section>
        ) : null}
        {payments.filter((p) => p.status === 'pending').map((p) => (
          <section key={p.id} role="status" className="mt-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5" data-testid="payment-pending">
            <Clock3 aria-hidden className="mt-0.5 size-6 shrink-0 text-amber-700" />
            <div>
              <p className="font-bold text-ink-900">{t.paymentReceivedTitle}</p>
              <p className="mt-1 text-ink-700">{t.paymentReceivedText.replace('{amount}', m(Number(p.amount))).replace('{method}', (methods.find((x) => x.code === p.method)?.title) || p.method).replace('{trx}', p.trx_id || (p.proof_doc_id ? t.payShotShort : '–'))}</p>
            </div>
          </section>
        ))}

        {/* Status tracker */}
        {thanks ? null : <section className="mt-6 rounded-2xl border border-sand-200 bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-3">
            <span className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold', statusTone)} data-testid="booking-status">
              {st === 'cancelled' ? <XCircle aria-hidden className="size-4" /> : st === 'pending' ? <Clock3 aria-hidden className="size-4" /> : <CheckCircle2 aria-hidden className="size-4" />}
              {t.bookingStatus}: {(t as Record<string, string>)[`st_${st}`]}
            </span>
            <span className={cn('rounded-full px-3 py-1 text-sm font-semibold', payTone)} data-testid="payment-status">{t.paymentStatus}: {(t as Record<string, string>)[`ps_${verifying ? 'verifying' : b.payment_status}`]}</span>
          </div>
          <p className="mt-3 text-ink-700">{st === 'pending' ? t.pendingExplain : st === 'cancelled' ? t.cancelledExplain : t.confirmedExplain}</p>
          {st !== 'cancelled' ? (
            <ol className="mt-5 grid grid-cols-4 gap-1">
              {steps.map((s, i) => (
                <li key={s.key} className="text-center">
                  <div className="flex items-center">
                    <span className={cn('h-1 flex-1 rounded', i === 0 ? 'opacity-0' : s.done ? 'bg-forest-700' : 'bg-sand-200')} />
                    <span className={cn('grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold', s.done ? 'bg-forest-700 text-white' : 'bg-sand-200 text-ink-500')}>{s.done ? <Check aria-hidden className="size-4" /> : i + 1}</span>
                    <span className={cn('h-1 flex-1 rounded', i === steps.length - 1 ? 'opacity-0' : steps[i + 1].done ? 'bg-forest-700' : 'bg-sand-200')} />
                  </div>
                  <p className={cn('mt-2 text-xs font-semibold sm:text-sm', s.done ? 'text-forest-900' : 'text-ink-500')}>{s.label}</p>
                </li>
              ))}
            </ol>
          ) : null}
        </section>}

        {amounts && !thanks && (online.length || manual.length) ? (
          <details className="group mt-6 overflow-hidden rounded-2xl bg-white shadow-[0_18px_40px_-24px_rgba(18,21,48,.4)] ring-1 ring-forest-200" data-testid="pay-card" open={!waiting && (st !== 'pending' || !payments.length || !!rejected)}>
            <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 bg-forest-900 px-5 py-4 text-white sm:px-6 [&::-webkit-details-marker]:hidden">
              <h2 className="text-xl font-bold">{tot.paid || waiting ? t.payRest : t.payNow}</h2>
              <p className="flex items-center gap-3 text-sm text-white/80"><span>{t.due}: <b className="font-display text-2xl tabular-nums text-white">{m(amounts.full)}</b></span><ChevronDown aria-hidden className="size-5 transition group-open:rotate-180" /></p>
            </summary>
            <div className="p-5 sm:p-7">
              <PayStep token={b.token} t={t} currencyFmt={{ locale, currency: cur }} advance={null} full={amounts.full} min={amounts.min} minPercent={amounts.minPercent} advancePercent={ps.advancePercent}
                online={online.map((g) => ({ code: g.code, title: g.title }))}
                manual={manual.map((x) => ({ code: x.code, title: x.title, instructions: x.instructions, details: x.details }))} />
            </div>
          </details>
        ) : null}

        {docItems.length || docs.length || b.item_type === 'visa' ? (
          <DocumentUploader token={b.token} t={t} closed={st === 'cancelled'}
            items={docItems.map((i) => ({ key: i.key, label: locale === 'en' ? i.label_en : i.label_bn, note: locale === 'en' ? i.note_en : i.note_bn, required: i.required }))}
            docs={docs.map((d) => ({ id: d.id, item_key: d.item_key, original_name: d.original_name, size: d.size, uploaded_by: d.uploaded_by, created_at: String(d.created_at) }))} />
        ) : null}

        {/* Trip and price on screen. The invoice itself (PDF) appears only after staff release it. */}
        {thanks ? null : <section className="mt-6 overflow-hidden rounded-2xl border border-sand-200 bg-white" aria-label={t.tripDetails}>
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-dashed border-sand-300 bg-gradient-to-r from-forest-50 to-white px-5 py-5 sm:px-6">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-ember-600">{t.tripDetails}</p>
              <h2 className="mt-1 text-xl font-bold text-forest-950">{b.item_title || b.destination}</h2>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-700">
                {item?.location || (b.item_title && b.destination) ? <span className="inline-flex items-center gap-1"><MapPin aria-hidden className="size-4 text-forest-700" />{item?.location || b.destination}</span> : null}
                <span className="inline-flex items-center gap-1"><CalendarDays aria-hidden className="size-4 text-forest-700" />{b.check_in ? fmtDay(b.check_in) : t.notSet}{b.check_out && !isDayTrip(b.check_in, b.check_out) ? ` → ${fmtDay(b.check_out)}` : ''}{n ? ` · ${n} ${t.nightsShort}` : isDayTrip(b.check_in, b.check_out) ? ` · ${t.dayTrip}` : ''}</span>
                <span className="inline-flex items-center gap-1"><Users aria-hidden className="size-4 text-forest-700" />{b.adults} {t.adultsShort}{b.children ? `, ${b.children} ${t.childrenShort}` : ''}</span>
              </div>
            </div>
          </div>
          {trip.plan ? (
            <div className="border-b border-dashed border-sand-300 bg-ember-50/60 px-5 py-4 sm:px-6" data-testid="guest-trip-plan">
              <p className="text-xs font-semibold uppercase tracking-wider text-ember-700">{t.tripPlan}</p>
              <p className="mt-1 whitespace-pre-line text-sm font-medium text-ink-900">{trip.plan}</p>
            </div>
          ) : null}
          <div className="grid gap-6 px-5 py-5 sm:grid-cols-2 sm:px-6">
            <div className="text-sm">
              <p className="text-ink-500">{t.billedTo}</p>
              <p className="mt-1 text-base font-semibold text-ink-900">{b.name}</p>
              <p className="text-ink-700">{b.phone}</p>
              {b.email ? <p className="text-ink-700">{b.email}</p> : null}
              <p className="mt-3 text-ink-500">{t.issued}: <span className="text-ink-900">{fmtDay(b.created_at)}</span></p>
            </div>
            <dl className="space-y-1.5 text-sm">
              {tot.lines.map((l, i) => (
                <div key={i} className="flex justify-between gap-3"><dt className="text-ink-700">{l.label}{l.qty > 1 ? ` × ${l.qty}` : ''}</dt><dd className="font-semibold tabular-nums">{m(l.amount)}</dd></div>
              ))}
              {tot.discount ? <div className="flex justify-between"><dt className="text-ink-700">{t.discount}</dt><dd className="tabular-nums">−{m(tot.discount)}</dd></div> : null}
              <div className="flex justify-between border-t border-sand-200 pt-2 text-base"><dt className="font-bold">{Number(b.price_confirmed) ? t.total : t.estimatedTotal}</dt><dd className="font-bold tabular-nums">{tot.total ? m(tot.total) : t.priceToConfirm}</dd></div>
              <div className="flex justify-between"><dt className="text-ink-700">{t.paid}</dt><dd className="tabular-nums text-forest-800">{m(tot.paid)}</dd></div>
              <div className={cn('flex justify-between rounded-md px-3 py-2 text-base font-bold', tot.total && tot.due <= 0 ? 'bg-forest-50 text-forest-800' : 'bg-ember-50 text-ember-700')}><dt>{t.due}</dt><dd className="tabular-nums" data-testid="amount-due">{m(tot.due)}</dd></div>
              {!Number(b.price_confirmed) && tot.total ? <p className="text-xs text-ink-500">{t.estimateNote}</p> : null}
            </dl>
          </div>
          {payments.length ? (
            <div className="border-t border-sand-200 px-5 py-4 sm:px-6">
              <p className="mb-2 text-sm font-semibold text-forest-950">{t.paymentHistory}</p>
              <ul className="space-y-1 text-sm">
                {payments.map((p) => (
                  <li key={p.id} className="flex flex-wrap justify-between gap-2"><span className="capitalize text-ink-700">{fmtDay(p.created_at)} · {p.method}{p.trx_id ? ` · ${p.trx_id}` : ''}</span>
                    <span className="flex items-center gap-2"><span className="tabular-nums font-semibold">{m(Number(p.amount))}</span><span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', p.status === 'verified' ? 'bg-forest-100 text-forest-800' : 'bg-sand-200 text-ink-700')}>{(t as Record<string, string>)[`py_${p.status}`] || p.status}</span></span></li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>}

        <section className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-forest-50 p-5 sm:p-6">
          <div><p className="font-bold text-forest-950">{t.needHelp}</p><p className="text-sm text-ink-700">{t.invoiceNo}: <b className="font-mono">{b.invoice_no}</b></p></div>
          <div className="flex flex-wrap gap-2">
            {biz.phone_primary ? <a href={`tel:${biz.phone_primary}`} className="inline-flex items-center gap-2 rounded-md bg-white px-4 py-2.5 text-sm font-semibold text-forest-900"><Phone aria-hidden className="size-4" />{biz.phone_primary}</a> : null}
            {biz.whatsapp ? <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-md bg-[#1fa855] px-4 py-2.5 text-sm font-semibold text-white"><MessageCircle aria-hidden className="size-4" />WhatsApp</a> : null}
            <Link href={lp(locale, '/')} className="inline-flex items-center rounded-md px-4 py-2.5 text-sm font-semibold text-forest-900 underline">{t.backToSite}</Link>
          </div>
        </section>
      </div>

      {/* A4 customer copy, shown only when printing */}
      {invoice ? <div className="print-only print-area">
        <Invoice data={invData} template={(b.invoice_template as Template) || defaults.template} copy="customer" lang={locale} />
        <TripSheet data={invData} trip={trip} lang={locale} />
      </div> : null}
    </div>
  );
}
