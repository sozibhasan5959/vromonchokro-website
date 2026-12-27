import { DateInput } from '@/components/DateInput';
import Link from 'next/link';
import { query } from '@/lib/db';
import { can, requireUser } from '@/lib/server/auth';
import { bookingScope } from '@/lib/server/scope';
import { BulkDelete, DeleteOne, Pick, PickAll } from '@/components/admin/BulkDelete';
import { staffList } from '@/lib/server/bookings';
import { PaymentActions } from '@/components/admin/BookingAdmin';
import { Badge, Empty, PageTitle, btn, fmtDate, inputCls } from '@/components/admin/ui';

export const metadata = { title: 'Payments' };
const tk = (n: unknown) => `৳${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const STATUSES = ['pending', 'verified', 'rejected', 'initiated', 'failed', 'refunded'];

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requireUser(can.viewPayments);
  const sp = await searchParams;
  const all = can.seeAll(me);
  const where: string[] = [all ? '1 = 1' : `(p.received_by = ${me.id} OR ${bookingScope(me)})`]; const params: (string | number)[] = [];
  if (/^\d+$/.test(sp.staff || '') && all) { where.push("p.received_by = ? AND p.submitted_by <> 'gateway'"); params.push(Number(sp.staff)); }
  if (sp.staff === 'none') where.push("p.received_by IS NULL AND p.submitted_by <> 'gateway'");
  if (sp.staff === 'online') where.push("p.submitted_by = 'gateway'");
  // Links from the dashboard count a verified payment on the day it was verified.
  const on = sp.by === 'received' ? 'COALESCE(p.confirmed_at, p.created_at)' : 'p.created_at';
  if (sp.status && STATUSES.includes(sp.status)) { where.push('p.status = ?'); params.push(sp.status); }
  if (sp.q) { where.push('(b.invoice_no LIKE ? OR p.trx_id LIKE ? OR b.phone LIKE ? OR b.name LIKE ?)'); for (let i = 0; i < 4; i++) params.push(`%${sp.q.slice(0, 80)}%`); }
  if (sp.from && /^\d{4}-\d{2}-\d{2}$/.test(sp.from)) { where.push(`${on} >= ?`); params.push(`${sp.from} 00:00:00`); }
  if (sp.to && /^\d{4}-\d{2}-\d{2}$/.test(sp.to)) { where.push(`${on} <= ?`); params.push(`${sp.to} 23:59:59`); }
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const [rows, staff, [sum], [{ got }]] = await Promise.all([
    query<Record<string, any>>(`SELECT p.*, b.invoice_no, b.name, b.phone, g.name AS received_name, c.name AS confirmed_name FROM booking_payments p JOIN bookings b ON b.id = p.booking_id
      LEFT JOIN users g ON g.id = p.received_by LEFT JOIN users c ON c.id = p.confirmed_by ${w} ORDER BY p.id DESC LIMIT 200`, params),
    staffList(),
    query<Record<string, string>>(`SELECT
      COALESCE(SUM(CASE WHEN p.status = 'verified' AND p.confirmed_at >= DATE_FORMAT(CURDATE(), '%Y-%m-01') THEN amount END), 0) AS month,
      COALESCE(SUM(CASE WHEN p.status = 'verified' AND DATE(p.confirmed_at) = CURDATE() THEN amount END), 0) AS today,
      COALESCE(SUM(CASE WHEN p.status = 'pending' THEN amount END), 0) AS pending FROM booking_payments p JOIN bookings b ON b.id = p.booking_id WHERE ${where[0]}`),
    query<{ got: string }>(`SELECT COALESCE(SUM(CASE WHEN p.status = 'verified' THEN amount END), 0) AS got FROM booking_payments p JOIN bookings b ON b.id = p.booking_id ${w}`, params),
  ]);
  const seeBooking = can.manageBookings(me);
  const canVerify = can.verifyPayments(me);
  const canDelete = can.deleteBookings(me);
  return (
    <>
      <PageTitle title="Payments" sub={all ? 'Every payment across all bookings. Payments guests report wait here until someone checks and verifies them.' : 'Payments of your own bookings and the ones you received.'} />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[['Verified today', sum.today], ['Verified this month', sum.month], ['Waiting for verification', sum.pending], ...(where.length > 1 ? [['Verified in this list', got]] : [])].map(([l, v]) => (
          <div key={l} className="rounded-xl border border-ink-100 bg-white p-4"><p className="text-xl font-bold text-forest-950">{tk(v)}</p><p className="text-xs text-ink-500">{l}</p></div>
        ))}
      </div>
      <form className="mb-4 flex flex-wrap items-end gap-2" role="search">
        {sp.by ? <input type="hidden" name="by" value={sp.by} /> : null}
        <input name="q" defaultValue={sp.q} placeholder="Invoice, trx ID, phone, name…" aria-label="Search payments" className={`${inputCls} max-w-xs`} />
        <select name="status" defaultValue={sp.status || ''} aria-label="Status" className={`${inputCls} w-auto!`}><option value="">All statuses</option>{STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}</select>
        {all ? <select name="staff" defaultValue={sp.staff || ''} aria-label="Received by" className={`${inputCls} w-auto!`}><option value="">Received by anyone</option>{staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}<option value="online">Paid online</option><option value="none">Nobody yet</option></select> : null}
        <label className="text-xs text-ink-500">From<span className="block w-40"><DateInput name="from" defaultValue={sp.from} className={inputCls} /></span></label>
        <label className="text-xs text-ink-500">To<span className="block w-40"><DateInput name="to" defaultValue={sp.to} className={inputCls} /></span></label>
        <button className={btn.secondary}>Filter</button>
        <Link href="/erp/payments" className={btn.ghost}>Clear</Link>
      </form>
      {rows.length ? (
        <BulkDelete type="payments" ids={rows.map((p) => Number(p.id))} enabled={canDelete}>
        <div className="overflow-x-auto rounded-xl border border-ink-100 bg-white">
          <table className="w-full min-w-[980px] text-sm">
            <thead className="border-b border-ink-100 bg-sand-100/60 text-left text-xs font-semibold uppercase tracking-wide text-ink-500">
              <tr>{canDelete ? <th className="w-8 py-3 pl-4"><PickAll /></th> : null}<th className="px-4 py-3">Date</th><th className="px-3 py-3">Invoice / guest</th><th className="px-3 py-3">Method / trx</th><th className="px-3 py-3 text-right">Amount</th><th className="px-3 py-3">Status</th><th className="px-3 py-3">Staff</th><th className="px-4 py-3" /></tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id} className="border-t border-ink-100 align-top">
                  {canDelete ? <td className="py-3 pl-4"><Pick id={Number(p.id)} label={`payment of ${p.name}`} /></td> : null}
                  <td className="px-4 py-3 text-xs">{fmtDate(p.created_at, true)}<div className="text-ink-500">{p.submitted_by}</div></td>
                  <td className="px-3 py-3">{seeBooking ? <Link href={`/erp/bookings/${p.booking_id}`} className="font-mono font-semibold text-forest-800 hover:underline">{p.invoice_no}</Link> : <span className="font-mono font-semibold">{p.invoice_no}</span>}<div className="text-xs text-ink-500">{p.name} · {p.phone}</div></td>
                  <td className="px-3 py-3"><span className="font-semibold capitalize">{p.method}</span>{p.trx_id ? <div className="font-mono text-xs">{p.trx_id}</div> : null}{p.sender ? <div className="text-xs text-ink-500">from {p.sender}</div> : null}{p.proof_doc_id ? <a href={`/api/erp/bookings/${p.booking_id}/documents/${p.proof_doc_id}`} target="_blank" rel="noopener noreferrer" className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-forest-800 underline" data-testid="proof-link">Screenshot</a> : null}</td>
                  <td className="px-3 py-3 text-right font-semibold tabular-nums">{tk(p.amount)}{p.claimed_amount !== null && Number(p.claimed_amount) !== Number(p.amount) ? <div className="text-xs font-semibold text-ember-700">wrote {tk(p.claimed_amount)}</div> : null}</td>
                  <td className="px-3 py-3"><Badge value={p.status} /></td>
                  <td className="px-3 py-3 text-xs text-ink-700">{p.submitted_by === 'gateway' ? <div>Paid online</div> : p.received_name ? <div>Received: <b>{p.received_name}</b></div> : null}{p.confirmed_name ? <div>Checked: {p.confirmed_name}</div> : null}</td>
                  <td className="px-4 py-3"><PaymentActions p={p} staff={staff} me={me.id} canVerify={canVerify} />{canDelete ? <span className="inline-block align-middle"><DeleteOne type="payments" id={Number(p.id)} what={`payment ${tk(p.amount)} of ${p.name}`} /></span> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </BulkDelete>
      ) : <Empty>No payments match.</Empty>}
    </>
  );
}
