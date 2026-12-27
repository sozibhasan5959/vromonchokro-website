import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { CalendarDays, Check, Clock3, MapPin, Phone, ShieldCheck, Users } from 'lucide-react';
import { ctx } from '@/lib/page';
import { digits, formatMoney, lp } from '@/lib/i18n';
import { bookingItem, bookingRoomLines, getBookingByToken, invoiceTotals } from '@/lib/server/bookings';
import { publicMethods } from '@/lib/server/payments';
import { payable, paySettings } from '@/lib/server/booking-pay';
import { fmtDay, isDayTrip, nights } from '@/components/invoice/Invoice';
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
  const amounts = await payable(b, ps);
  if (!amounts) redirect(lp(locale, `/booking/${token}`));
  const cur = b.currency || 'BDT';
  const m = (n: number) => formatMoney(n, cur, locale);
  const n = nights(b.check_in, b.check_out);
  const holdLive = !!b.hold_expires_at && (await queryOne<{ live: number }>('SELECT ? > NOW() AS live', [b.hold_expires_at]))?.live === 1;
  const biz = settings.business || {};
  const steps = [t.payStepDetails, t.payStepPay, t.payStepDone];

  const dayTrip = isDayTrip(b.check_in, b.check_out);

  return (
    <div className="bg-sand-50 pb-20">
      <div className="bg-forest-900 pb-28 pt-8 text-white sm:pt-10">
        <div className="container-x max-w-5xl">
          <ol className="mx-auto flex max-w-lg items-center gap-2" aria-label="Booking steps" data-testid="pay-steps">
            {steps.map((s, i) => (
              <li key={s} className={cn('flex min-w-0 items-center gap-2', i < steps.length - 1 && 'flex-1')} aria-current={i === 1 ? 'step' : undefined}>
                <span className={cn('grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold', i === 0 ? 'bg-white text-forest-900' : i === 1 ? 'bg-ember-600 text-white ring-4 ring-ember-600/30' : 'bg-white/15 text-white/70')}>{i === 0 ? <Check aria-hidden className="size-4" strokeWidth={3} /> : digits(i + 1, locale)}</span>
                <span className={cn('truncate text-sm font-semibold', i === 1 ? 'text-white' : 'text-white/65')}>{s}</span>
                {i < steps.length - 1 ? <span className={cn('h-0.5 min-w-3 flex-1 rounded', i === 0 ? 'bg-white' : 'bg-white/20')} /> : null}
              </li>
            ))}
          </ol>
          <h1 className="mt-8 text-center font-display text-3xl font-bold sm:text-4xl" data-testid="pay-title">{t.payPageTitle}</h1>
          <p className="mx-auto mt-2 max-w-xl text-center text-white/75">{t.payPageText}</p>
        </div>
      </div>

      <div className="container-x -mt-20 max-w-5xl">
        {sp.pay === 'failed' ? <p role="alert" className="mb-5 rounded-xl bg-ember-600 px-5 py-4 font-semibold text-white">{t.payFailed}</p> : null}
        {sp.pay === 'cancelled' ? <p role="status" className="mb-5 rounded-xl bg-sand-200 px-5 py-4 font-semibold text-ink-900">{t.payCancelled}</p> : null}

        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-6">
          <section className="order-2 rounded-3xl bg-white p-5 shadow-[0_30px_60px_-40px_rgba(18,21,48,.55)] ring-1 ring-sand-200 sm:p-8 lg:order-1">
            {b.room_id ? (
              <p role="status" className="mb-6 flex items-center gap-2 rounded-xl bg-river-50 px-4 py-3 text-sm font-semibold text-river-800" data-testid="stay-hold">
                <Clock3 aria-hidden className="size-4 shrink-0" />{holdLive ? t.stayHeld.replace('{time}', String(b.hold_expires_at).slice(11, 16)) : t.stayHoldExpired}
              </p>
            ) : null}
            <PayStep token={b.token} t={t} currencyFmt={{ locale, currency: cur }}
              advance={amounts.advance} full={amounts.full} min={amounts.min} minPercent={amounts.minPercent} advancePercent={ps.advancePercent} open={amounts.open}
              online={methods.filter((x) => x.kind === 'online').map((g) => ({ code: g.code, title: g.title }))}
              manual={methods.filter((x) => x.kind === 'manual').map((x) => ({ code: x.code, title: x.title, instructions: x.instructions, details: x.details }))} />
          </section>

          <aside className="order-1 overflow-hidden rounded-3xl bg-white shadow-[0_30px_60px_-40px_rgba(18,21,48,.55)] ring-1 ring-sand-200 lg:sticky lg:top-36 lg:order-2" data-testid="pay-summary">
            <div className="px-5 pb-4 pt-5">
              <p className="text-xs font-semibold text-ink-500">{t.payBookingFor} <span className="font-mono text-ink-700" data-testid="invoice-no">{b.invoice_no}</span></p>
              <h2 className="mt-1 text-lg font-bold leading-snug text-forest-950">{b.item_title || b.destination}</h2>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-ink-700 lg:flex-col">
                {item?.location ? <p className="flex items-center gap-2"><MapPin aria-hidden className="size-4 shrink-0 text-forest-700" />{item.location}</p> : null}
                <p className="flex items-center gap-2" data-testid="pay-dates"><CalendarDays aria-hidden className="size-4 shrink-0 text-forest-700" />{b.check_in ? digits(fmtDay(b.check_in), locale) : t.notSet}{b.check_out && !dayTrip ? ` → ${digits(fmtDay(b.check_out), locale)}` : ''}{n ? ` · ${digits(n, locale)} ${t.nightsShort}` : dayTrip ? ` · ${t.dayTrip}` : ''}</p>
                <p className="flex items-center gap-2"><Users aria-hidden className="size-4 shrink-0 text-forest-700" />{digits(b.adults, locale)} {t.adultsShort}{b.children ? `, ${digits(b.children, locale)} ${t.childrenShort}` : ''}</p>
              </div>
            </div>
            <dl className="space-y-1.5 border-t border-dashed border-sand-300 px-5 py-4 text-sm">
              {tot.total ? (
                <>
                  {tot.lines.map((l, i) => <div key={i} className="flex justify-between gap-3"><dt className="text-ink-700">{l.label}{l.qty > 1 ? ` × ${digits(l.qty, locale)}` : ''}</dt><dd className="tabular-nums">{m(l.amount)}</dd></div>)}
                  {tot.discount ? <div className="flex justify-between"><dt className="text-ink-700">{t.discount}</dt><dd className="tabular-nums">−{m(tot.discount)}</dd></div> : null}
                </>
              ) : null}
              <div className={cn('flex items-baseline justify-between gap-3', tot.total && 'pt-2')}><dt className="font-bold text-forest-950">{Number(b.price_confirmed) ? t.total : t.estimatedTotal}</dt><dd className={cn('text-right font-bold tabular-nums text-forest-950', tot.total ? 'font-display text-2xl' : 'text-sm')} data-testid="pay-total">{tot.total ? m(tot.total) : t.priceToConfirm}</dd></div>
              {!Number(b.price_confirmed) && tot.total ? <p className="text-xs text-ink-500">{t.estimateNote}</p> : null}
            </dl>
            <div className="flex items-start gap-2 bg-forest-50 px-5 py-3.5 text-xs text-ink-700">
              <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-forest-700" />
              <span><b className="block text-forest-950">{t.payGateNote}</b>{t.payEdit}{biz.phone_primary ? <> · <a href={`tel:${biz.phone_primary}`} className="inline-flex items-center gap-1 font-semibold text-forest-900"><Phone aria-hidden className="size-3" />{biz.phone_primary}</a></> : null}</span>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
