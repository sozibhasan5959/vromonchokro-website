import { shareOf } from '@/lib/server/availability';
import Link from 'next/link';
import { Fragment } from 'react';
import { notFound } from 'next/navigation';
import { ArrowLeft, FileText, Mail, MessageCircle, Phone } from 'lucide-react';
import { query, queryOne } from '@/lib/db';
import { can, requireUser } from '@/lib/server/auth';
import { bookingItem, bookingPayments, getBooking, invoiceTotals, bookingRoomLines, staffList } from '@/lib/server/bookings';
import { publicOrigin } from '@/lib/server/request';
import { lp } from '@/lib/i18n';
import { BookingNoteForm, BookingWorkflow, DetailsForm, InternalNote, PaymentActions, PaymentForm, PricingForm, ShareLink, TripPlanForm, DeleteBooking } from '@/components/admin/BookingAdmin';
import { Badge, Card, btn, fmtDate } from '@/components/admin/ui';
import { fmtDay, isDayTrip, nights } from '@/components/invoice/Invoice';
import { DeleteOne } from '@/components/admin/BulkDelete';
import { seesBooking } from '@/lib/server/scope';
import { BookingDesk, MinPaySelect } from '@/components/admin/BookingDesk';
import { minPercent, paySettings } from '@/lib/server/booking-pay';
import { getSettings } from '@/lib/repos/content';
import { LinkedTasks } from '@/components/admin/LinkedTasks';
import { SheetBadge, SheetRetry } from '@/components/admin/AvailabilityAdmin';
import { BookingDocs } from '@/components/admin/BookingDocs';
import { PROOF_KEY, checklistFor, listDocs, parseDocItems } from '@/lib/server/documents';

export const metadata = { title: 'Booking' };
const tk = (n: unknown) => `৳${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export default async function BookingDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ edit?: string }> }) {
  const me = await requireUser(can.manageBookings);
  const id = Number((await params).id);
  const startEdit = (await searchParams).edit === '1';
  if (!Number.isInteger(id) || id <= 0) notFound();
  const b = await getBooking(id);
  if (!b || !seesBooking(me, b)) notFound();
  const room = b.room_id ? await queryOne<{ name: string; property: string; property_id: number }>(
    'SELECT COALESCE(r.name_en, r.name_bn) AS name, COALESCE(p.name_en, p.name_bn) AS property, p.id AS property_id FROM property_rooms r JOIN properties p ON p.id = r.property_id WHERE r.id = ?', [b.room_id]).catch(() => null) : null;
  // Every room of a multi-room booking (older bookings have only bookings.room_id).
  const roomLines = b.room_id ? await query<{ name: string; qty: number; price: string }>(
    `SELECT COALESCE(r.name_en, r.name_bn) AS name, br.qty, br.price_per_night AS price FROM booking_rooms br JOIN property_rooms r ON r.id = br.room_id
      WHERE br.booking_id = ? ORDER BY br.id`, [id]).catch(() => []) : [];
  const share = b.share_kind ? await shareOf(b).catch(() => null) : null;
  const [item, payments, staff, notes, enquiry, origin] = await Promise.all([
    bookingItem(b, 'en'), bookingPayments(id), staffList(),
    query<Record<string, any>>('SELECT n.*, u.name AS author FROM booking_notes n LEFT JOIN users u ON u.id = n.user_id WHERE n.booking_id = ? ORDER BY n.id DESC', [id]),
    b.enquiry_id ? queryOne<{ id: number; reference: string }>('SELECT id, reference FROM enquiries WHERE id = ?', [b.enquiry_id]) : Promise.resolve(null),
    publicOrigin(),
  ]);
  const [docItems, docs] = await Promise.all([checklistFor(b).catch(() => []), listDocs(id).then((x) => x.filter((d) => d.item_key !== PROOF_KEY)).catch(() => [])]);
  const extraKeys = new Set(parseDocItems(b.doc_items, 'x').map((x) => x.key));
  const tot = invoiceTotals(b, await bookingRoomLines(b, 'en'));
  const nameOf = (uid: number | null) => (uid ? staff.find((s) => s.id === Number(uid))?.name ?? null : null);
  const autoMin = await minPercent({ ...b, min_pay_percent: null } as typeof b, paySettings((await getSettings()).booking));
  const canEdit = can.editBookings(me);
  const canVerify = can.verifyPayments(me);
  const n = nights(b.check_in, b.check_out);
  const link = `${origin}${lp(b.locale === 'bn' ? 'bn' : 'en', `/booking/${b.token}`)}`;
  const d = String(b.phone).replace(/\D/g, '');
  const wa = d.startsWith('880') ? d : d.startsWith('0') ? `88${d}` : d;
  let extras: { label: string; amount: number }[] = [];
  try { extras = JSON.parse(b.extras_json || '[]'); } catch { /* ignore */ }

  const rows: [string, React.ReactNode][] = [
    ['Service', <span key="t" className="capitalize">{b.item_type}</span>],
    ['Package / item', b.item_title || '–'],
    ['Location', item?.location || b.destination || '–'],
    ['Duration', item?.duration || '–'],
    ['Check-in / travel', b.check_in ? fmtDay(b.check_in) : 'Not set'],
    ['Check-out / return', b.check_out ? `${fmtDay(b.check_out)}${n ? ` · ${n} night${n > 1 ? 's' : ''}` : isDayTrip(b.check_in, b.check_out) ? ' · Day trip' : ''}` : '–'],
    ['Guests', `${b.adults} adult${b.adults === 1 ? '' : 's'}${b.children ? `, ${b.children} child${b.children === 1 ? '' : 'ren'}` : ''}${b.rooms ? ` · ${b.rooms} room${b.rooms > 1 ? 's' : ''}` : ''}`],
    ['Preferred payment', b.preferred_payment || '–'],
    ['Source', `${b.source} · ${b.locale === 'bn' ? 'বাংলা' : 'English'}`],
    ['Created', fmtDate(b.created_at, true)],
  ];
  const aiChat = b.source === 'ai_assistant' ? await queryOne<{ id: number }>('SELECT id FROM ai_chats WHERE booking_id = ? LIMIT 1', [id]).catch(() => null) : null;
  if (aiChat) rows.push(['Taken by', <Link key="ai" className="text-forest-800 underline" href={`/erp/assistant/chats/${aiChat.id}`} data-testid="booking-ai-chat">AI assistant · chat #{aiChat.id}</Link>]);
  if (enquiry) rows.push(['From enquiry', <Link key="e" className="text-forest-800 underline" href={`/erp/enquiries/${enquiry.id}`}>{enquiry.reference}</Link>]);

  return (
    <>
      <Link href="/erp/bookings" className="mb-4 inline-flex items-center gap-1 text-sm text-ink-500 hover:text-ink-900"><ArrowLeft className="size-4" />All bookings</Link>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="font-mono text-2xl font-bold text-forest-950">{b.invoice_no}</h1>
        {Number(b.awaiting_payment) ? <Badge value="not paid yet" /> : null}<Badge value={b.status} /><a href="#payments" title="Show payments" data-testid="detail-pay-status"><Badge value={b.payment_status} /></a>
        <div className="ml-auto flex flex-wrap gap-2">
          <Link href={`/erp/bookings/${id}/invoice`} className={btn.primary}><FileText className="size-4" />Invoice (print / PDF)</Link>
        </div>
      </div>
      <BookingDesk me={me.id} staff={staff} canEdit={canEdit} canRelease={canEdit || canVerify} canAssign={can.assign(me)} total={tot.total} due={tot.due} waiting={payments.filter((p) => p.status === 'pending').length}
        b={{ id, status: b.status, assigned_to: b.assigned_to ?? null, checkout_staff: b.checkout_staff ?? null, email: b.email ?? null,
          checked_in_at: b.checked_in_at, in_at: fmtDate(b.checked_in_at, true), in_by: nameOf(b.checked_in_by), checked_out_at: b.checked_out_at, out_at: fmtDate(b.checked_out_at, true), out_by: nameOf(b.checked_out_by),
          invoice_released_at: b.invoice_released_at, released_at: fmtDate(b.invoice_released_at, true), released_by: nameOf(b.invoice_released_by), invoice_mailed_at: b.invoice_mailed_at }} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          <Card title="Guest">
            <p className="text-xl font-semibold">{b.name}</p>
            <div className="mt-1 space-y-0.5 text-sm text-ink-700"><p>{b.phone}</p>{b.email ? <p>{b.email}</p> : null}{b.address ? <p>{b.address}</p> : null}</div>
            <div className="mt-4 flex flex-wrap gap-2">
              <a href={`tel:${b.phone}`} className={btn.secondary}><Phone className="size-4" />Call</a>
              <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className={btn.secondary}><MessageCircle className="size-4" />WhatsApp</a>
              {b.email ? <a href={`mailto:${b.email}?subject=${encodeURIComponent(`Booking ${b.invoice_no}`)}&body=${encodeURIComponent(link)}`} className={btn.secondary}><Mail className="size-4" />Email</a> : null}
            </div>
          </Card>
          <Card title="Booking">
            <dl className="grid gap-x-6 gap-y-2.5 text-sm sm:grid-cols-[170px_1fr]">
              {rows.map(([k, v]) => (<Fragment key={k}><dt className="text-ink-500">{k}</dt><dd>{v}</dd></Fragment>))}
            </dl>
            {b.customer_note ? <div className="mt-4 whitespace-pre-wrap rounded-lg bg-sand-100 p-4 text-sm"><b>Guest note:</b> {b.customer_note}</div> : null}
            {b.cancelled_reason ? <p className="mt-3 text-sm text-ember-700">Cancelled: {b.cancelled_reason}</p> : null}
            <DetailsForm id={id} b={b} canEdit={canEdit} startOpen={startEdit} />
          </Card>
          <div id="payments" className="scroll-mt-24" />
          {Number(b.awaiting_payment) ? <p className="rounded-xl border border-ember-600/30 bg-ember-50 px-4 py-3 text-sm text-ember-800" data-testid="draft-note"><b>Not paid yet.</b> The guest filled the booking form on the website but has not paid or reported a payment. Call them to follow up. Recording a payment or confirming moves it into the normal list.</p> : null}
          <Card title="Payments">
            <div className="mb-4 grid grid-cols-3 gap-3 text-center">
              <div className="rounded-lg bg-sand-100 p-3"><p className="text-xs text-ink-500">Total</p><p className="font-bold tabular-nums">{tot.total ? tk(tot.total) : '–'}</p></div>
              <div className="rounded-lg bg-forest-50 p-3"><p className="text-xs text-ink-500">Paid (verified)</p><p className="font-bold tabular-nums text-forest-800">{tk(tot.paid)}</p></div>
              <div className="rounded-lg bg-ember-50 p-3"><p className="text-xs text-ink-500">Due</p><p className="font-bold tabular-nums text-ember-700" data-testid="erp-due">{tk(tot.due)}</p></div>
            </div>
            {payments.length ? (
              <div className="relative mb-5 overflow-x-auto">
                <table className="w-full min-w-[540px] text-sm">
                  <thead className="text-left text-xs uppercase text-ink-500"><tr><th className="py-2">Date</th><th>Method / trx</th><th className="text-right">Amount</th><th className="px-3">Status</th><th>Staff</th></tr></thead>
                  <tbody>
                    {payments.map((p) => (
                      <tr key={p.id} className="border-t border-ink-100 align-top">
                        <td className="py-2 pr-2 text-xs">{fmtDate(p.created_at, true)}<div className="text-ink-500">{p.submitted_by}</div></td>
                        <td className="pr-2"><span className="font-semibold capitalize">{p.method}</span>{p.trx_id ? <div className="font-mono text-xs">{p.trx_id}</div> : null}{p.sender ? <div className="text-xs text-ink-500">from {p.sender}</div> : null}{p.proof_doc_id ? <a href={`/api/erp/bookings/${id}/documents/${p.proof_doc_id}`} target="_blank" rel="noopener noreferrer" className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-forest-800 underline" data-testid="proof-link">Screenshot</a> : null}{p.note ? <div className="text-xs text-ink-500">{p.note}</div> : null}</td>
                        <td className="text-right font-semibold tabular-nums">{tk(p.amount)}{p.claimed_amount !== null && Number(p.claimed_amount) !== Number(p.amount) ? <div className="text-xs font-semibold text-ember-700" data-testid="claimed">wrote {tk(p.claimed_amount)}</div> : null}</td>
                        <td className="px-3 py-2"><Badge value={p.status} /><div className="mt-1.5"><PaymentActions p={p} staff={staff} me={me.id} canVerify={canVerify} /></div></td>
                        <td className="text-xs text-ink-700">{p.submitted_by === 'gateway' ? <div>Paid online</div> : p.received_name ? <div>Received: <b>{p.received_name}</b></div> : null}{p.confirmed_name ? <div>Checked: {p.confirmed_name}</div> : null}{can.deleteBookings(me) ? <DeleteOne type="payments" id={Number(p.id)} what={`payment ${tk(p.amount)}`} /> : null}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="mb-4 text-sm text-ink-500">No payments yet.</p>}
            {b.status !== 'cancelled' ? <details className="rounded-lg border border-ink-100 p-4" open={!payments.length}><summary className="cursor-pointer text-sm font-semibold">Record a payment</summary><div className="mt-4"><PaymentForm id={id} staff={staff} me={me.id} canVerify={canVerify} due={tot.due} /></div></details> : null}
          </Card>
          <Card title={`Customer documents${docs.length ? ` (${docs.length})` : ''}`}>
            <BookingDocs id={id} canEdit={canEdit} source={b.item_type && b.item_type !== 'custom' ? b.item_type : null}
              items={docItems.map((i) => ({ ...i, extra: extraKeys.has(i.key) }))}
              docs={docs.map((d) => ({ ...d, created_at: String(d.created_at) }))} />
          </Card>
          <Card title="Timeline & notes">
            <BookingNoteForm id={id} />
            <ol className="mt-6 space-y-4 border-l-2 border-sand-200 pl-4">
              {notes.map((x) => (
                <li key={x.id} className="text-sm"><p className="text-xs text-ink-500">{x.author || 'System'} · {fmtDate(x.created_at, true)}</p><p className="mt-1 whitespace-pre-wrap">{x.note}</p></li>
              ))}
              <li className="text-sm"><p className="text-xs text-ink-500">{fmtDate(b.created_at, true)}</p><p className="mt-1">Booking received ({b.source}).</p></li>
            </ol>
          </Card>
        </div>
        <aside className="space-y-6">
          <LinkedTasks type="booking" id={id} label={`booking ${b.invoice_no}`} me={me} />
          {b.room_id ? (
            <Card title="Room & partner sheet">
              <div data-testid="room-sheet">
                <p className="text-sm text-ink-700">Instant room booking{room ? <>: <b>{roomLines.length ? roomLines.map((l) => `${l.name}${l.qty > 1 ? ` ×${l.qty}` : ''}`).join(', ') : room.name}</b> at <Link className="underline" href={`/erp/availability/${room.property_id}`}>{room.property}</Link></> : null}.</p>
                {share ? <p className="mt-2 rounded-md bg-forest-50 px-3 py-2 text-sm text-forest-900" data-testid="share-info">Shared room: <b>{({ male: 'men only', female: 'women only', mixed: 'family / mixed' } as Record<string, string>)[share.kind] || share.kind}</b> group, {share.seats} bed{share.seats === 1 ? '' : 's'}{share.slot ? <>, group #{share.slot}</> : null}{Number(b.infants) ? `, ${b.infants} small child free` : ''}. Other guests in the same group share this room.</p> : null}
                {b.hold_expires_at && b.status === 'pending' ? <p className="mt-1 text-xs text-ink-500">Held for online payment until {fmtDate(b.hold_expires_at, true)}.</p> : null}
                <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">Partner sheet: <SheetBadge s={b.sheet_status || 'none'} note={b.sheet_error} /></p>
                {b.sheet_error ? <p className={`mt-2 rounded-md px-3 py-2 text-sm ${b.sheet_status === 'conflict' ? 'bg-ember-50 font-semibold text-ember-800' : 'bg-sand-100 text-ink-700'}`}>{b.sheet_error}</p> : null}
                {b.sheet_status === 'conflict' ? <p className="mt-2 text-xs text-ink-700">The resort filled this room in their sheet before our booking was written. Call the resort: move the guest to another room/date or refund.</p> : null}
                {canEdit ? <div className="mt-3"><SheetRetry id={id} status={b.sheet_status} /></div> : null}
              </div>
            </Card>
          ) : null}
          <Card title="Workflow & staff"><BookingWorkflow id={id} status={b.status} staff={staff} me={me.id} receivedBy={b.received_by} confirmedBy={b.confirmed_by} canEdit={canEdit} /></Card>
          <Card title="Price">{b.promo_code ? <p className="mb-3 rounded-md bg-forest-50 px-3 py-2 text-sm text-forest-900" data-testid="booking-promo">Promo code <b className="font-mono">{b.promo_code}</b>{Number(b.discount) ? ' applied to the discount below.' : ' used. Add the discount when you confirm the price.'}</p> : null}<PricingForm id={id} unit={b.unit_price === null ? null : Number(b.unit_price)} qty={Number(b.quantity || 1)} discount={Number(b.discount || 0)} extras={extras} currency={b.currency} priceConfirmed={!!Number(b.price_confirmed)} canEdit={canEdit} /><MinPaySelect id={id} value={b.min_pay_percent ?? null} auto={autoMin} canEdit={canEdit} /></Card>
          <Card title="Customer link"><p className="mb-2 text-xs text-ink-500">The guest sees the booking status and payment options here, and the invoice once you show it. Anyone with the link can see this booking, so send it only to the guest.</p><ShareLink url={link} phone={b.phone} text={`${b.name}, your booking ${b.invoice_no}:`} /></Card>
          <Card title="Trip plan for the guest"><TripPlanForm id={id} value={b.trip_plan || ''} /><Link href={`/erp/bookings/${id}/invoice?copies=customer&trip=1`} className="mt-3 inline-block text-sm font-semibold text-forest-800 underline">Preview / download trip PDF</Link></Card>
          <Card title="Office note"><InternalNote id={id} value={b.internal_note || ''} canEdit={canEdit} /></Card>
          <Card title="Technical"><p className="break-all text-xs text-ink-500">IP {b.ip || '–'}<br />{b.user_agent || ''}</p></Card>
          {can.deleteBookings(me) ? (
            <Card title="Delete">
              <p className="mb-3 text-sm text-ink-700">For wrong or test bookings. Only the master admin can delete, with their password. To keep the record, set the status to Cancelled instead.</p>
              <DeleteBooking id={id} invoiceNo={b.invoice_no} name={b.name} paid={Number(b.paid_amount || 0)} after="list" />
            </Card>
          ) : null}
        </aside>
      </div>
    </>
  );
}
