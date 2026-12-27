import Link from 'next/link';
import { DateInput } from '@/components/DateInput';
import { dhakaToday, dmy } from '@/lib/dates';
import { PRESETS, rangeOf } from '@/lib/server/analytics';
import { collectors, moneyIn, type Collector } from '@/lib/server/money';
import { btn, inputCls } from './ui';

export const taka = (n: unknown) => `৳${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
export type RangeSP = { r?: string; from?: string; to?: string };
const listOf = (c: Collector, from: string, to: string, status: string) => `/erp/payments?${new URLSearchParams({ by: 'received', status, from, to, ...(c.key === 'online' ? { staff: 'online' } : c.key === 'none' ? { staff: 'none' } : c.id ? { staff: String(c.id) } : {}) })}`;

export function RangePicker({ base, r, id }: { base: string; r: { key: string; from: string; to: string }; id: string }) {
  const today = dhakaToday();
  return (
    <div className="flex flex-wrap items-end gap-2" id={id}>
      <nav className="flex flex-wrap gap-1.5" aria-label="Period">
        {PRESETS.map(([k, l]) => <Link key={k} href={`${base}?r=${k}#${id}`} scroll={false} aria-current={r.key === k ? 'true' : undefined} className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${r.key === k ? 'border-forest-800 bg-forest-800 text-white' : 'border-ink-100 bg-white text-ink-700 hover:border-forest-600'}`}>{l}</Link>)}
      </nav>
      <form action={`${base}#${id}`} className="flex flex-wrap items-end gap-2">
        <label className="text-xs text-ink-500">From<span className="block w-36"><DateInput name="from" max={today} defaultValue={r.key === 'custom' ? r.from : ''} className={inputCls} /></span></label>
        <label className="text-xs text-ink-500">To<span className="block w-36"><DateInput name="to" max={today} defaultValue={r.key === 'custom' ? r.to : ''} className={inputCls} /></span></label>
        <button className={btn.secondary}>Show</button>
      </form>
    </div>
  );
}

/** Booked, received and due in one look, and who received the money. */
export async function MoneyPanel({ sp, base, expenses }: { sp: RangeSP; base: string; expenses: boolean }) {
  const r = rangeOf(sp, 'month');
  const [m, people] = await Promise.all([moneyIn(r.from, r.to), collectors(r.from, r.to)]);
  const pct = m.booked ? Math.round((m.paid / m.booked) * 100) : 0;
  const days = r.from === r.to ? dmy(r.from) : `${dmy(r.from)} to ${dmy(r.to)}`;
  const box: { l: string; v: string; s: string; href?: string; tone?: string; id: string }[] = [
    { id: 'received', l: 'Money received', v: taka(m.received), s: `${m.payments} checked payment${m.payments === 1 ? '' : 's'}`, href: `/erp/payments?by=received&status=verified&from=${r.from}&to=${r.to}`, tone: 'text-emerald-700' },
    { id: 'waiting', l: 'Waiting to be checked', v: taka(m.waiting), s: `${m.waitingN} payment${m.waitingN === 1 ? '' : 's'}, all days`, href: '/erp/payments?status=pending', tone: m.waitingN ? 'text-amber-700' : undefined },
    { id: 'all-due', l: 'Total due now', v: taka(m.allDue), s: `${m.dueBookings} booking${m.dueBookings === 1 ? '' : 's'}, all days`, href: '/erp/bookings?pay=due', tone: m.allDue ? 'text-ember-700' : undefined },
    ...(expenses ? [
      { id: 'spent', l: 'Expenses', v: taka(m.spent), s: 'Write down an expense', href: '/erp/r/expenses/new' },
      { id: 'left', l: 'Left after expenses', v: taka(m.received - m.spent), s: 'received minus expenses', tone: m.received < m.spent ? 'text-ember-700' : undefined },
    ] : []),
    ...(m.refunded ? [{ id: 'refunded', l: 'Refunded', v: taka(m.refunded), s: 'given back to guests', href: '/erp/payments?status=refunded' }] : []),
  ];
  return (
    <section className="mb-6 min-w-0 rounded-xl border border-ink-100 bg-white p-5" data-testid="money-panel">
      <h2 className="mb-3 text-lg font-bold text-forest-950">Money <span className="font-normal text-ink-500">{days}</span></h2>
      <RangePicker base={base} r={r} id="money" />

      <div className="mt-5 rounded-xl bg-sand-100/70 p-4">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <div><p className="text-sm text-ink-700">Bookings worth <span className="text-ink-500">({m.bookings})</span></p><p className="text-3xl font-bold text-forest-950" data-testid="money-booked">{taka(m.booked)}</p></div>
          <div className="flex gap-8">
            <div><p className="flex items-center gap-1.5 text-sm text-ink-700"><span aria-hidden className="size-2.5 rounded-sm bg-forest-700" />Paid</p><p className="text-xl font-bold text-ink-900" data-testid="money-paid">{taka(m.paid)}</p></div>
            <div><p className="flex items-center gap-1.5 text-sm text-ink-700"><span aria-hidden className="size-2.5 rounded-sm bg-ember-600" />Due</p><p className="text-xl font-bold text-ink-900" data-testid="money-due">{taka(m.due)}</p></div>
          </div>
        </div>
        {m.booked ? <div className="mt-3 flex h-3 gap-0.5 overflow-hidden rounded" role="img" aria-label={`${pct}% paid, ${100 - pct}% due`}>{m.paid ? <span className="bg-forest-700" style={{ width: `${(m.paid / m.booked) * 100}%` }} /> : null}{m.due ? <span className="flex-1 bg-ember-600" /> : null}</div> : null}
        <p className="mt-2 text-xs text-ink-500">Bookings made in these days and what is paid on them until now. Cancelled ones are left out.</p>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-3 xl:grid-cols-5">
        {box.map((b) => (
          <div key={b.id}><dt className="text-sm text-ink-700">{b.l}</dt><dd className={`text-2xl font-bold tabular-nums ${b.tone || 'text-forest-950'}`} data-testid={`money-${b.id}`}>{b.v}</dd><dd className="text-xs text-ink-500">{b.href ? <Link href={b.href} className="underline hover:text-ink-900">{b.s}</Link> : b.s}</dd></div>
        ))}
      </dl>

      <h3 className="mb-2 mt-6 font-bold text-forest-950">Who received how much</h3>
      <CollectorTable rows={people} from={r.from} to={r.to} />
    </section>
  );
}

function CollectorTable({ rows, from, to }: { rows: Collector[]; from: string; to: string }) {
  if (!rows.length) return <p className="text-sm text-ink-500">No payments in these days.</p>;
  const sum = (k: 'cash' | 'mobile' | 'bank' | 'total' | 'waiting' | 'n') => rows.reduce((s, r) => s + r[k], 0);
  const R = 'px-3 py-2.5 text-right tabular-nums whitespace-nowrap';
  return (
    <div className="-mx-5 overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm" data-testid="collectors">
        <thead className="border-y border-ink-100 text-left text-xs text-ink-500"><tr><th className="py-2 pl-5 pr-3 font-medium">Received by</th><th className="px-3 text-right font-medium">Cash</th><th className="px-3 text-right font-medium">bKash, Nagad, Rocket</th><th className="px-3 text-right font-medium">Bank, card, other</th><th className="px-3 text-right font-medium">Total received</th><th className="py-2 pl-3 pr-5 text-right font-medium">Not checked yet</th></tr></thead>
        <tbody>
          {rows.map((c) => (
            <tr key={`${c.key}${c.id || ''}`} className="border-b border-ink-100" data-testid={`collector-${c.id || c.key}`}>
              <td className="py-2.5 pl-5 pr-3 font-semibold text-ink-900">{c.name}<span className="ml-2 text-xs font-normal text-ink-500">{c.n} payment{c.n === 1 ? '' : 's'}</span></td>
              <td className={R}>{c.cash ? taka(c.cash) : '–'}</td><td className={R}>{c.mobile ? taka(c.mobile) : '–'}</td><td className={R}>{c.bank ? taka(c.bank) : '–'}</td>
              <td className={`${R} font-bold text-forest-950`}><Link href={listOf(c, from, to, 'verified')} className="hover:underline">{taka(c.total)}</Link></td>
              <td className={`${R} pr-5 ${c.waiting ? 'font-semibold text-amber-700' : 'text-ink-500'}`}>{c.waiting ? <Link href={listOf(c, from, to, 'pending')} className="hover:underline">{taka(c.waiting)}</Link> : '–'}</td>
            </tr>
          ))}
        </tbody>
        <tfoot><tr className="font-bold"><td className="py-2.5 pl-5 pr-3">Total</td><td className={R}>{taka(sum('cash'))}</td><td className={R}>{taka(sum('mobile'))}</td><td className={R}>{taka(sum('bank'))}</td><td className={R}>{taka(sum('total'))}</td><td className={`${R} pr-5`}>{taka(sum('waiting'))}</td></tr></tfoot>
      </table>
    </div>
  );
}
