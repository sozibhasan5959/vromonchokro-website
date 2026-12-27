import { dmy } from '@/lib/dates';
import { DateInput } from '@/components/DateInput';
import Link from 'next/link';
import { Download, Eye, Pencil, Plus, Printer } from 'lucide-react';
import { DeleteBooking } from '@/components/admin/BookingAdmin';
import { AssignPicker } from '@/components/admin/BookingDesk';
import { query } from '@/lib/db';
import { can, requireUser } from '@/lib/server/auth';
import { BOOKING_STATUSES, PAYMENT_STATUSES, listBookings, staffList } from '@/lib/server/bookings';
import { Badge, Empty, PageTitle, Pager, btn, fmtDate, inputCls } from '@/components/admin/ui';
import { bookingScope } from '@/lib/server/scope';
import { BulkDelete, Pick, PickAll } from '@/components/admin/BulkDelete';
import { PayStatusButton, type PayRow } from '@/components/admin/PayStatusButton';

export const metadata = { title: 'Bookings' };
type SP = Record<string, string | undefined>;
const tk = (n: unknown) => `৳${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export default async function BookingsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireUser(can.manageBookings);
  const sp = await searchParams;
  const all = can.seeAll(me), mine = bookingScope(me, 'bookings');
  const canDelete = can.deleteBookings(me);
  const f = { q: sp.q, status: sp.status, pay: sp.pay, type: sp.type, from: sp.from, to: sp.to, staff: sp.mine ? String(me.id) : sp.staff, stage: sp.stage };
  const [data, staff, [kpi]] = await Promise.all([
    listBookings(f, Number(sp.page) || 1, bookingScope(me)),
    staffList(),
    query<Record<string, string>>(`SELECT
      (SELECT COUNT(*) FROM bookings WHERE status = 'pending' AND awaiting_payment = 0 AND ${mine}) AS pending,
      (SELECT COUNT(*) FROM bookings WHERE awaiting_payment = 1 AND status <> 'cancelled' AND ${mine}) AS unpaid,
      (SELECT COUNT(*) FROM bookings WHERE status = 'confirmed' AND check_in >= CURDATE() AND ${mine}) AS upcoming,
      (SELECT COUNT(*) FROM booking_payments p JOIN bookings b ON b.id = p.booking_id WHERE p.status = 'pending' AND ${bookingScope(me)}) AS pay_pending,
      (SELECT COALESCE(SUM(total - paid_amount), 0) FROM bookings WHERE status IN ('confirmed','completed') AND ${mine}) AS receivable`),
  ]);
  const ids = data.rows.map((b) => Number(b.id));
  const pays = ids.length ? await query<PayRow & { booking_id: number }>(
    `SELECT id, booking_id, amount, method, channel, status, trx_id, sender, submitted_by, proof_doc_id, DATE_FORMAT(created_at, '%Y-%m-%d %H:%i') AS created_at
       FROM booking_payments WHERE booking_id IN (${ids.map(() => '?').join(',')}) ORDER BY id`, ids) : [];
  const paysOf = (id: number) => pays.filter((p) => Number(p.booking_id) === id).map((p) => ({ ...p, amount: Number(p.amount) }));
  const qs = (extra: SP = {}) => new URLSearchParams(Object.entries({ ...sp, ...extra }).filter(([, v]) => v) as [string, string][]).toString();
  const cards = [
    { l: 'Waiting for confirmation', v: kpi.pending, href: '/erp/bookings?status=pending' },
    { l: 'Upcoming confirmed trips', v: kpi.upcoming, href: '/erp/bookings?status=confirmed' },
    { l: 'Payments to verify', v: kpi.pay_pending, href: '/erp/payments?status=pending' },
    { l: 'Receivable (confirmed)', v: tk(kpi.receivable), href: '/erp/bookings?status=confirmed&pay=partial' },
  ];

  return (
    <>
      <PageTitle title="Bookings" sub={all ? 'Search by invoice number, name, phone or transaction ID.' : 'Your own bookings, and new ones nobody has taken yet. Press “Take it” to make one yours.'}
        actions={<><a className={btn.secondary} href={`/api/erp/bookings/export?${qs({ page: '' })}`}><Download className="size-4" />Export CSV</a><Link className={btn.primary} href="/erp/bookings/new"><Plus className="size-4" />New booking</Link></>} />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((c) => <Link key={c.l} href={c.href} className="rounded-xl border border-ink-100 bg-white p-4 hover:border-forest-600"><p className="text-2xl font-bold text-forest-950">{c.v}</p><p className="text-xs text-ink-500">{c.l}</p></Link>)}
      </div>
      <nav className="mb-4 flex flex-wrap gap-2" aria-label="Status">
        {['', ...BOOKING_STATUSES].map((s) => (
          <Link key={s || 'all'} href={`/erp/bookings?${qs({ status: s, stage: '', page: '' })}`} aria-current={!sp.stage && (sp.status || '') === s ? 'true' : undefined}
            className={`rounded-full border px-3 py-1 text-sm font-semibold capitalize ${!sp.stage && (sp.status || '') === s ? 'border-forest-800 bg-forest-800 text-white' : 'border-ink-100 bg-white text-ink-700'}`}>{s || 'All'}</Link>
        ))}
        <Link href={`/erp/bookings?${qs({ stage: 'unpaid', status: '', page: '' })}`} aria-current={sp.stage === 'unpaid' ? 'true' : undefined} data-testid="tab-unpaid"
          title="Guests who filled the booking form but have not paid yet. Call them to follow up."
          className={`rounded-full border px-3 py-1 text-sm font-semibold ${sp.stage === 'unpaid' ? 'border-ember-600 bg-ember-600 text-white' : 'border-dashed border-ember-600/50 bg-white text-ember-700'}`}>Not paid yet{Number(kpi.unpaid) ? ` (${kpi.unpaid})` : ''}</Link>
      </nav>
      <form className="mb-4 flex flex-wrap items-end gap-2" role="search">
        {sp.status ? <input type="hidden" name="status" value={sp.status} /> : null}
        {sp.stage ? <input type="hidden" name="stage" value={sp.stage} /> : null}
        <input name="q" defaultValue={sp.q} placeholder="Invoice no., name, phone, trx ID…" aria-label="Search bookings" className={`${inputCls} max-w-xs`} />
        <select name="pay" defaultValue={sp.pay || ''} aria-label="Payment" className={`${inputCls} w-auto!`}><option value="">Any payment</option><option value="due">Has money due</option>{PAYMENT_STATUSES.map((p) => <option key={p} value={p}>{p}</option>)}</select>
        <select name="staff" defaultValue={sp.staff || ''} aria-label="Staff" className={`${inputCls} w-auto!`}><option value="">{all ? 'Any staff' : 'Mine and free ones'}</option><option value="none">Not assigned yet</option>{all ? staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>) : null}</select>
        <label className="text-xs text-ink-500">From<span className="block w-40"><DateInput name="from" defaultValue={sp.from} className={inputCls} /></span></label>
        <label className="text-xs text-ink-500">To<span className="block w-40"><DateInput name="to" defaultValue={sp.to} className={inputCls} /></span></label>
        <label className="flex items-center gap-2 px-2 py-2 text-sm"><input type="checkbox" name="mine" value="1" defaultChecked={!!sp.mine} className="accent-forest-700" />Assigned to me</label>
        <button className={btn.secondary}>Filter</button>
        <Link href="/erp/bookings" className={btn.ghost}>Clear</Link>
      </form>
      {data.rows.length ? (
        <BulkDelete type="bookings" ids={ids} enabled={canDelete}>
        <div className="relative overflow-x-auto rounded-xl border border-ink-100 bg-white">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="border-b border-ink-100 bg-sand-100/60 text-left text-xs font-semibold uppercase tracking-wide text-ink-500">
              <tr>{canDelete ? <th className="w-8 py-3 pl-4"><PickAll /></th> : null}<th className="px-4 py-3">Invoice</th><th className="px-3 py-3">Guest</th><th className="px-3 py-3">Booking</th><th className="px-3 py-3">Dates</th><th className="px-3 py-3 text-right">Total / due</th><th className="px-3 py-3">Assigned to</th><th className="px-4 py-3">Status</th><th className="px-3 py-3"><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody>
              {data.rows.map((b) => (
                <tr key={b.id} className={`border-t border-ink-100 hover:bg-sand-100/40 ${b.status === 'pending' ? 'font-medium' : ''}`}>
                  {canDelete ? <td className="py-3 pl-4"><Pick id={Number(b.id)} label={b.invoice_no} /></td> : null}
                  <td className="px-4 py-3"><Link href={`/erp/bookings/${b.id}`} className="font-mono font-semibold text-forest-800 hover:underline">{b.invoice_no}</Link><div className="text-xs text-ink-500">{fmtDate(b.created_at, true)} · {b.source === 'ai_assistant' ? 'AI chat' : b.source}</div></td>
                  <td className="px-3 py-3">{b.name}<div className="text-xs text-ink-500">{b.phone}</div></td>
                  <td className="max-w-[240px] px-3 py-3"><span className="line-clamp-2">{b.item_title || b.destination}</span><div className="text-xs capitalize text-ink-500">{b.item_type} · {b.adults}+{b.children}</div></td>
                  <td className="whitespace-nowrap px-3 py-3">{b.check_in ? dmy(b.check_in) : '–'}{b.check_out ? <div className="text-xs text-ink-500">{b.check_out === b.check_in ? 'Day trip' : `→ ${dmy(b.check_out)}`}</div> : null}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">{Number(b.total) ? tk(b.total) : '–'}<div className="text-xs text-ember-700">{Number(b.total) - Number(b.paid_amount) > 0 ? `due ${tk(Number(b.total) - Number(b.paid_amount))}` : ''}</div></td>
                  <td className="px-3 py-3 text-xs text-ink-700"><AssignPicker path={`/api/erp/bookings/${b.id}`} value={b.assigned_to ?? null} users={staff} label={`Assign ${b.invoice_no} to`} disabled={!can.assign(me)} takeAs={me.id} />{b.receiver ? <div className="mt-1 text-ink-500">Received by {b.receiver}</div> : (b.source === 'ai_assistant' ? <span className="rounded-full bg-sky-100 px-2 py-0.5 font-semibold text-sky-800">AI assistant</span> : null)}</td>
                  <td className="px-4 py-3"><div className="flex flex-wrap gap-1">{Number(b.awaiting_payment) ? <Badge value="not paid yet" /> : <Badge value={b.status} />}{b.checked_in_at && !b.checked_out_at ? <Badge value="checked in" /> : null}<PayStatusButton bookingId={Number(b.id)} invoiceNo={b.invoice_no} status={b.payment_status} total={Number(b.total)} paid={Number(b.paid_amount)} payments={paysOf(Number(b.id))} />{Number(b.pending_payments) ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">{b.pending_payments} to verify</span> : null}{b.sheet_status === 'conflict' ? <span className="rounded-full bg-ember-600 px-2 py-0.5 text-xs font-semibold text-white">Room conflict</span> : b.sheet_status === 'failed' ? <span className="rounded-full bg-ember-50 px-2 py-0.5 text-xs font-semibold text-ember-700">Sheet write failed</span> : null}</div></td>
                  <td className="whitespace-nowrap px-3 py-3"><div className="flex gap-1">
                    <Link href={`/erp/bookings/${b.id}`} className={btn.ghost} title="View" aria-label={`View ${b.invoice_no}`}><Eye className="size-4" /></Link>
                    {can.editBookings(me) ? <Link href={`/erp/bookings/${b.id}?edit=1#edit`} className={btn.ghost} title="Edit" aria-label={`Edit ${b.invoice_no}`} data-testid={`edit-booking-${b.id}`}><Pencil className="size-4" /></Link> : null}
                    <Link href={`/erp/bookings/${b.id}/invoice`} className={btn.ghost} title="Invoice (print / PDF)" aria-label={`Invoice ${b.invoice_no}`}><Printer className="size-4" /></Link>
                    {can.deleteBookings(me) ? <DeleteBooking id={Number(b.id)} invoiceNo={b.invoice_no} name={b.name} paid={Number(b.paid_amount || 0)} compact /> : null}
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </BulkDelete>
      ) : <Empty>{sp.stage === 'unpaid' ? 'No unpaid booking forms. Guests who fill the form but do not pay show up here.' : 'No bookings match. Website bookings appear here automatically.'}</Empty>}
      {sp.stage === 'unpaid' ? null : <p className="mt-3 text-xs text-ink-500">Website bookings appear here once the guest pays or reports a payment. Forms filled without paying are under “Not paid yet”.</p>}
      <Pager page={data.page} pages={data.pages} href={(p) => `/erp/bookings?${qs({ page: String(p) })}`} />
    </>
  );
}
