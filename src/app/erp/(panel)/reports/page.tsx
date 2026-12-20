import Link from 'next/link';
import { ChevronLeft, ChevronRight, Phone } from 'lucide-react';
import { query, queryOne } from '@/lib/db';
import { can, requireUser } from '@/lib/server/auth';
import { dhakaToday } from '@/lib/dates';
import { Card, PageTitle, fmtDate } from '@/components/admin/ui';

export const metadata = { title: 'Reports' };
export const dynamic = 'force-dynamic';

const tk = (n: number | string | null | undefined) => `৳${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const shift = (m: string, d: number) => { const dt = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + d, 1)); return dt.toISOString().slice(0, 7); };

/** Owner's monthly numbers: sales, cash in, expenses, money still to collect, trips leaving soon, staff. */
export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  await requireUser(can.verifyPayments);
  const today = dhakaToday();
  const sp = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(sp.m || '') ? sp.m! : today.slice(0, 7);
  const from = `${month}-01`;
  const to = `${shift(month, 1)}-01`;
  const week = new Date(Date.parse(today) + 7 * 864e5).toISOString().slice(0, 10);

  const [sales, cash, spent, dues, leaving, items, staff, sources] = await Promise.all([
    queryOne<{ n: number; total: number; cancelled: number }>(
      `SELECT SUM(status <> 'cancelled') AS n, COALESCE(SUM(CASE WHEN status <> 'cancelled' THEN total END), 0) AS total, SUM(status = 'cancelled') AS cancelled
         FROM bookings WHERE awaiting_payment = 0 AND created_at >= ? AND created_at < ?`, [from, to]),
    queryOne<{ amount: number; n: number }>(
      `SELECT COALESCE(SUM(amount), 0) AS amount, COUNT(*) AS n FROM booking_payments WHERE status = 'verified' AND COALESCE(confirmed_at, created_at) >= ? AND COALESCE(confirmed_at, created_at) < ?`, [from, to]),
    queryOne<{ amount: number }>('SELECT COALESCE(SUM(amount), 0) AS amount FROM expenses WHERE spent_on >= ? AND spent_on < ?', [from, to]).catch(() => ({ amount: 0 })),
    query<{ id: number; invoice_no: string; name: string; phone: string; item_title: string | null; check_in: string | null; total: number; paid_amount: number; status: string }>(
      `SELECT id, invoice_no, name, phone, item_title, DATE_FORMAT(check_in, '%Y-%m-%d') AS check_in, total, paid_amount, status FROM bookings
        WHERE awaiting_payment = 0 AND status <> 'cancelled' AND total > paid_amount AND total > 0 ORDER BY check_in IS NULL, check_in, id LIMIT 60`),
    query<{ id: number; invoice_no: string; name: string; phone: string; item_title: string | null; check_in: string; adults: number; children: number; status: string; due: number }>(
      `SELECT id, invoice_no, name, phone, item_title, DATE_FORMAT(check_in, '%Y-%m-%d') AS check_in, adults, children, status, GREATEST(total - paid_amount, 0) AS due FROM bookings
        WHERE awaiting_payment = 0 AND status IN ('confirmed', 'pending') AND check_in BETWEEN ? AND ? ORDER BY check_in, id LIMIT 60`, [today, week]),
    query<{ item_title: string; n: number; total: number }>(
      `SELECT COALESCE(item_title, destination, 'Other') AS item_title, COUNT(*) AS n, COALESCE(SUM(total), 0) AS total FROM bookings
        WHERE awaiting_payment = 0 AND status <> 'cancelled' AND created_at >= ? AND created_at < ? GROUP BY 1 ORDER BY total DESC, n DESC LIMIT 8`, [from, to]),
    query<{ name: string; n: number; total: number }>(
      `SELECT u.name, COUNT(*) AS n, COALESCE(SUM(b.total), 0) AS total FROM bookings b JOIN users u ON u.id = COALESCE(b.received_by, b.assigned_to, b.created_by)
        WHERE b.awaiting_payment = 0 AND b.status <> 'cancelled' AND b.created_at >= ? AND b.created_at < ? GROUP BY u.id ORDER BY n DESC LIMIT 12`, [from, to]),
    query<{ source: string; n: number }>(
      `SELECT COALESCE(NULLIF(source, ''), 'website') AS source, COUNT(*) AS n FROM bookings WHERE awaiting_payment = 0 AND created_at >= ? AND created_at < ? GROUP BY 1 ORDER BY n DESC`, [from, to]),
  ]);
  const totalDue = dues.reduce((s, d) => s + Number(d.total) - Number(d.paid_amount), 0);
  const net = Number(cash?.amount) - Number(spent?.amount);
  const label = new Date(`${from}T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const kpis = [
    { l: 'Bookings', v: String(Number(sales?.n) || 0), s: `${Number(sales?.cancelled) || 0} cancelled` },
    { l: 'Booked value', v: tk(sales?.total), s: 'non-cancelled bookings made this month' },
    { l: 'Cash received', v: tk(cash?.amount), s: `${Number(cash?.n) || 0} verified payments` },
    { l: 'Expenses', v: tk(spent?.amount), s: 'from ERP > Expenses' },
    { l: 'Cash in minus expenses', v: tk(net), s: net >= 0 ? 'positive' : 'negative', tone: net >= 0 ? 'text-forest-800' : 'text-ember-700' },
    { l: 'Still to collect', v: tk(totalDue), s: `${dues.length} bookings with a due (all months)`, tone: 'text-ember-700' },
  ];

  return (
    <>
      <PageTitle title="Reports" sub="Monthly sales, cash and expenses, money still to collect, and trips leaving this week."
        actions={
          <div className="flex items-center gap-1 rounded-lg border border-ink-100 bg-white p-1">
            <Link className="rounded p-1.5 hover:bg-sand-100" href={`/erp/reports?m=${shift(month, -1)}`} aria-label="Previous month"><ChevronLeft className="size-4" /></Link>
            <span className="min-w-32 text-center text-sm font-semibold" data-testid="report-month">{label}</span>
            <Link className="rounded p-1.5 hover:bg-sand-100" href={`/erp/reports?m=${shift(month, 1)}`} aria-label="Next month"><ChevronRight className="size-4" /></Link>
          </div>
        } />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" data-testid="report-kpis">
        {kpis.map((k) => (
          <div key={k.l} className="rounded-xl border border-ink-100 bg-white p-5">
            <p className="text-sm text-ink-500">{k.l}</p>
            <p className={`mt-1 text-2xl font-bold tabular-nums ${k.tone || 'text-forest-950'}`}>{k.v}</p>
            <p className="mt-1 text-xs text-ink-500">{k.s}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card title="Leaving in the next 7 days">
          {leaving.length ? (
            <ul className="divide-y divide-ink-100" data-testid="report-leaving">
              {leaving.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                  <span className="min-w-0"><b className="text-ink-900">{fmtDate(b.check_in)}</b> · <Link className="font-semibold text-forest-800 hover:underline" href={`/erp/bookings/${b.id}`}>{b.name}</Link> · {b.item_title || '–'} <span className="text-ink-500">({Number(b.adults) + Number(b.children)} pax{b.status === 'pending' ? ', not confirmed' : ''})</span></span>
                  <span className="flex items-center gap-3">{Number(b.due) > 0 ? <span className="font-semibold text-ember-700">due {tk(b.due)}</span> : <span className="text-forest-700">paid</span>}<a href={`tel:${b.phone}`} className="text-ink-500 hover:text-forest-800" aria-label={`Call ${b.name}`}><Phone className="size-4" /></a></span>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-ink-500">No trips leaving in the next 7 days.</p>}
        </Card>

        <Card title="Money still to collect">
          {dues.length ? (
            <ul className="divide-y divide-ink-100" data-testid="report-dues">
              {dues.slice(0, 25).map((b) => (
                <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                  <span className="min-w-0"><Link className="font-mono text-xs text-ink-500 hover:underline" href={`/erp/bookings/${b.id}`}>{b.invoice_no}</Link> <b className="text-ink-900">{b.name}</b> · {b.item_title || '–'}{b.check_in ? <span className="text-ink-500"> · {fmtDate(b.check_in)}</span> : null}</span>
                  <span className="flex items-center gap-3"><span className="font-semibold tabular-nums text-ember-700">{tk(Number(b.total) - Number(b.paid_amount))}</span><a href={`tel:${b.phone}`} className="text-ink-500 hover:text-forest-800" aria-label={`Call ${b.name}`}><Phone className="size-4" /></a></span>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-ink-500">Nothing to collect. Every booking is paid.</p>}
        </Card>

        <Card title={`Best sellers · ${label}`}>
          {items.length ? (
            <table className="w-full text-sm"><tbody>
              {items.map((i) => (
                <tr key={i.item_title} className="border-t border-ink-100 first:border-0"><td className="py-2 pr-2 text-ink-900">{i.item_title}</td><td className="py-2 text-right text-ink-500">{i.n} bookings</td><td className="py-2 pl-3 text-right font-semibold tabular-nums">{tk(i.total)}</td></tr>
              ))}
            </tbody></table>
          ) : <p className="text-sm text-ink-500">No bookings this month.</p>}
        </Card>

        <Card title={`Team and channels · ${label}`}>
          {staff.length ? (
            <table className="mb-4 w-full text-sm"><tbody>
              {staff.map((s) => (
                <tr key={s.name} className="border-t border-ink-100 first:border-0"><td className="py-2 text-ink-900">{s.name}</td><td className="py-2 text-right text-ink-500">{s.n} bookings</td><td className="py-2 pl-3 text-right font-semibold tabular-nums">{tk(s.total)}</td></tr>
              ))}
            </tbody></table>
          ) : <p className="mb-4 text-sm text-ink-500">No staff-handled bookings this month.</p>}
          <div className="flex flex-wrap gap-2">
            {sources.map((s) => <span key={s.source} className="rounded-full bg-sand-100 px-3 py-1 text-xs font-semibold capitalize text-ink-700">{s.source.replace(/_/g, ' ')}: {s.n}</span>)}
          </div>
        </Card>
      </div>
    </>
  );
}
