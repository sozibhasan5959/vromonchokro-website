import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { CalendarDays, Check, Clock3, MapPin, Phone, ShieldCheck, Users } from 'lucide-react';
import { ctx } from '@/lib/page';
import { formatMoney, lp } from '@/lib/i18n';
import { bookingItem, bookingRoomLines, getBookingByToken, invoiceTotals } from '@/lib/server/bookings';
import { publicMethods } from '@/lib/server/payments';
import { payableAmounts, paySettings } from '@/lib/server/booking-pay';
import { fmtDay, nights } from '@/components/invoice/Invoice';
import { PayStep } from '@/components/booking/PayStep';
import { queryOne } from '@/lib/db';
import { cn } from '@/lib/cn';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Payment', robots: { index: false, follow: false } };

type Props = { params: Promise<{ locale: string; token: string }>; searchParams: Promise<{ pay?: string }> };

/** Step 2 of a website booking: the guest pays here; the booking reaches staff once a payment is in. */
export default async function PayPage({ params, searchParams }: Props) {
  const { locale, t, settings } = await ctx(params);
  const { token } = await params;
  const sp = await searchParams;
  const b = await getBookingByToken(token);
  if (!b) notFound();
  if (Number(b.awaiting_payment) !== 1 || b.status !== 'pending') redirect(lp(locale, `/booking/${token}`));
  const ps = paySettings(settings.booking);
  const [item, methods, roomLines] = await Promise.all([bookingItem(b, locale), publicMethods(locale), bookingRoomLines(b, locale)]);
  const tot = invoiceTotals(b, roomLines);
  const amounts = payableAmounts(b, ps);
  const cur = b.currency || 'BDT';
  const m = (n: number) => formatMoney(n, cur, locale);
  const n = nights(b.check_in, b.check_out);
  const holdLive = !!b.hold_expires_at && (await queryOne<{ live: number }>('SELECT ? > NOW() AS live', [b.hold_expires_at]))?.live === 1;
  const biz = settings.business || {};
  const steps = [t.payStepDetails, t.payStepPay, t.payStepDone];

  return (
    <div className="bg-sand-50 pb-20">
      <div className="container-x max-w-5xl pt-8 sm:pt-12">
        <ol className="mx-auto mb-8 flex max-w-md items-center gap-2" aria-label="Booking steps" data-testid="pay-steps">
          {steps.map((s, i) => (
            <li key={s} className="flex min-w-0 flex-1 items-center gap-2" aria-current={i === 1 ? 'step' : undefined}>
              <span className={cn('grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold', i === 0 ? 'bg-forest-800 text-white' : i === 1 ? 'bg-ember-600 text-white' : 'bg-sand-200 text-ink-500')}>{i === 0 ? <Check aria-hidden className="size-4" /> : i + 1}</span>
              <span className={cn('truncate text-sm font-semibold', i === 1 ? 'text-forest-950' : 'text-ink-500')}>{s}</span>
              {i < steps.length - 1 ? <span className={cn('h-0.5 min-w-3 flex-1 rounded', i === 0 ? 'bg-forest-800' : 'bg-sand-200')} /> : null}
            </li>
          ))}
        </ol>

        {sp.pay === 'failed' ? <p role="alert" className="mb-5 rounded-xl bg-ember-600 px-5 py-4 font-semibold text-white">{t.payFailed}</p> : null}
        {sp.pay === 'cancelled' ? <p role="status" className="mb-5 rounded-xl bg-sand-200 px-5 py-4 font-semibold text-ink-900">{t.payCancelled}</p> : null}

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section className="order-2 rounded-2xl bg-white p-5 ring-1 ring-sand-200 sm:p-7 lg:order-1">
            <h1 className="font-display text-2xl font-bold text-forest-950 sm:text-3xl" data-testid="pay-title">{t.payPageTitle}</h1>
            <p className="mt-2 text-ink-500">{t.payPageText}</p>
            {b.room_id ? (
              <p role="status" className="mt-4 flex items-center gap-2 rounded-lg bg-river-50 px-4 py-2.5 text-sm font-semibold text-river-800" data-testid="stay-hold">
                <Clock3 aria-hidden className="size-4 shrink-0" />{holdLive ? t.stayHeld.replace('{time}', String(b.hold_expires_at).slice(11, 16)) : t.stayHoldExpired}
              </p>
            ) : null}
            <div className="mt-6 border-t border-sand-200 pt-6">
              <PayStep token={b.token} t={t} currencyFmt={{ locale, currency: cur }}
                advance={amounts?.advance ?? null} full={amounts?.full ?? tot.due} advancePercent={ps.advancePercent}
                online={methods.filter((x) => x.kind === 'online').map((g) => ({ code: g.code, title: g.title }))}
                manual={methods.filter((x) => x.kind === 'manual').map((x) => ({ code: x.code, title: x.title, instructions: x.instructions, details: x.details }))} />
            </div>
          </section>

          <aside className="order-1 overflow-hidden rounded-2xl bg-white ring-1 ring-sand-200 lg:sticky lg:top-36 lg:order-2" data-testid="pay-summary">
            <div className="bg-forest-900 px-5 py-4 text-white">
              <p className="text-xs font-semibold uppercase tracking-wider text-white/60">{t.payBookingFor} · <span className="font-mono" data-testid="invoice-no">{b.invoice_no}</span></p>
              <h2 className="mt-1 font-bold leading-snug">{b.item_title || b.destination}</h2>
            </div>
            <div className="space-y-2 px-5 py-4 text-sm text-ink-700">
              {item?.location ? <p className="flex items-center gap-2"><MapPin aria-hidden className="size-4 shrink-0 text-forest-700" />{item.location}</p> : null}
              <p className="flex items-center gap-2"><CalendarDays aria-hidden className="size-4 shrink-0 text-forest-700" />{b.check_in ? fmtDay(b.check_in) : t.notSet}{b.check_out ? ` → ${fmtDay(b.check_out)}` : ''}{n ? ` · ${n} ${t.nightsShort}` : ''}</p>
              <p className="flex items-center gap-2"><Users aria-hidden className="size-4 shrink-0 text-forest-700" />{b.adults} {t.adultsShort}{b.children ? `, ${b.children} ${t.childrenShort}` : ''}</p>
            </div>
            <dl className="space-y-1.5 border-t border-dashed border-sand-300 px-5 py-4 text-sm">
              {tot.lines.map((l, i) => <div key={i} className="flex justify-between gap-3"><dt className="text-ink-700">{l.label}{l.qty > 1 ? ` × ${l.qty}` : ''}</dt><dd className="tabular-nums">{m(l.amount)}</dd></div>)}
              {tot.discount ? <div className="flex justify-between"><dt className="text-ink-700">{t.discount}</dt><dd className="tabular-nums">−{m(tot.discount)}</dd></div> : null}
              <div className="flex justify-between border-t border-sand-200 pt-2 text-base"><dt className="font-bold text-forest-950">{Number(b.price_confirmed) ? t.total : t.estimatedTotal}</dt><dd className="font-bold tabular-nums text-forest-950" data-testid="pay-total">{m(tot.total)}</dd></div>
              {!Number(b.price_confirmed) ? <p className="text-xs text-ink-500">{t.estimateNote}</p> : null}
            </dl>
            <div className="flex items-start gap-2 border-t border-sand-200 bg-sand-50 px-5 py-3 text-xs text-ink-500">
              <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-forest-700" />
              <span>{t.payEdit}{biz.phone_primary ? <> · <a href={`tel:${biz.phone_primary}`} className="inline-flex items-center gap-1 font-semibold text-forest-900"><Phone aria-hidden className="size-3" />{biz.phone_primary}</a></> : null}</span>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
