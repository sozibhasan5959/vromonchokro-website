import Link from 'next/link';
import { notFound } from 'next/navigation';
import { MessageCircle, Pencil, Phone } from 'lucide-react';
import { query } from '@/lib/db';
import { can, requireUser } from '@/lib/server/auth';
import { getRequest, planBusiness, requestFacts } from '@/lib/server/dream';
import { PdfButton } from '@/components/booking/PdfButton';
import { planScope, seesEnquiry } from '@/lib/server/scope';
import { AssignPicker } from '@/components/admin/BookingDesk';
import { DeleteRequest, RequestNote, RequestStatus } from '@/components/admin/DreamAdmin';
import { DreamBadge } from '@/components/admin/DreamBadge';
import { NewPlanButton } from '@/components/admin/PlanBuilder';
import { btn, Card, fmtDate, PageTitle } from '@/components/admin/ui';
import { InvoiceStyles } from '@/components/invoice/Invoice';
import { RequestSheet } from '@/components/plan/RequestSheet';

export const metadata = { title: 'Dream tour request' };

export default async function DreamTourPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser(can.customTours);
  const id = Number((await params).id);
  const r = Number.isInteger(id) && id > 0 ? await getRequest(id) : null;
  if (!r || !seesEnquiry(me, r as unknown as Record<string, unknown>)) notFound();
  const [plans, notes, users, biz] = await Promise.all([
    query<{ id: number; plan_no: string; title: string; status: string; total: string; viewed_at: string | null }>('SELECT id, plan_no, title, status, total, viewed_at FROM tour_plans WHERE request_id = ? AND ' + planScope(me, 'tour_plans') + ' ORDER BY id DESC', [id]),
    query<{ id: number; note: string; created_at: string; name: string | null }>('SELECT n.id, n.note, n.created_at, u.name FROM tour_request_notes n LEFT JOIN users u ON u.id = n.user_id WHERE n.request_id = ? ORDER BY n.id DESC LIMIT 200', [id]),
    query<{ id: number; name: string }>('SELECT id, name FROM users WHERE is_active = 1 ORDER BY name'), planBusiness('en'),
  ]);
  const d = r.phone.replace(/\D/g, '');
  const wa = d.startsWith('880') ? d : d.startsWith('0') ? `88${d}` : d;
  const facts = requestFacts(r);
  return (
    <>
      <InvoiceStyles paper="A4" screenScale={false} />
      <style>{'@media screen { .print-only { display: none !important; } }'}</style>
      <PageTitle title={r.stops.map((s) => s.place).join(' + ') || r.name} sub={<Link href="/erp/custom-tours" className="hover:underline">All dream tour requests</Link>}
        actions={<><RequestStatus id={r.id} status={r.status} /><Link className={btn.secondary} href={`/erp/custom-tours/new?edit=${r.id}`}><Pencil className="size-4" />Change</Link><PdfButton label="PDF" busyLabel="Making PDF" fileName={`${r.reference}.pdf`} className={btn.secondary} />{can.deleteBookings(me) ? <DeleteRequest id={r.id} /> : null}</>} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="rounded-xl border border-ink-100 bg-white p-5 sm:p-8" data-testid="request-sheet"><RequestSheet r={r} facts={facts} /></section>
        <div className="space-y-4">
          <Card>
            <h2 className="font-display text-lg font-bold text-forest-950">Tour plan for this guest</h2>
            {plans.length ? <ul className="mt-3 divide-y divide-ink-100">{plans.map((p) => <li key={p.id} className="flex items-center justify-between gap-3 py-2.5"><Link href={`/erp/plans/${p.id}`} className="min-w-0 hover:underline"><span className="block truncate font-semibold text-forest-900">{p.title}</span><span className="text-sm text-ink-500">{p.plan_no}, ৳{Number(p.total).toLocaleString('en-IN')}{p.viewed_at ? ', opened by the guest' : ''}</span></Link><DreamBadge value={p.status} /></li>)}</ul> : <p className="mt-1 text-sm text-ink-500">Route, dates, people and questions are filled in for you. Add the prices and send it.</p>}
            <NewPlanButton requestId={r.id} label={plans.length ? 'Make another plan' : 'Make tour plan'} className={`${plans.length ? btn.secondary : btn.primary} mt-3 w-full`} />
            {r.booking_id && can.manageBookings(me) ? <Link href={`/erp/bookings/${r.booking_id}`} className={`${btn.secondary} mt-2 w-full`}>Open the booking</Link> : null}
          </Card>
          <Card>
            {r.phone ? <div className="grid grid-cols-2 gap-2"><a href={`tel:${r.phone}`} className={btn.secondary}><Phone className="size-4" />Call</a><a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className={btn.secondary}><MessageCircle className="size-4" />WhatsApp</a></div> : <p className="text-sm text-ink-500">No phone number yet.</p>}
            <label htmlFor="req-assign" className="mb-1 mt-4 block text-sm font-semibold text-ink-700">Who handles it</label>
            <AssignPicker id="req-assign" wide path={`/api/erp/custom-tours/${r.id}`} value={r.assigned_to} users={users} disabled={!can.assign(me)} takeAs={me.id} />
          </Card>
          <Card>
            <h2 className="mb-3 font-display text-lg font-bold text-forest-950">Notes</h2>
            <RequestNote id={r.id} />
            <ul className="mt-4 space-y-3">{notes.map((n) => <li key={n.id} className="border-l-2 border-sand-300 pl-3 text-sm"><p className="whitespace-pre-line text-ink-900">{n.note}</p><p className="text-xs text-ink-500">{n.name || 'Guest'}, {fmtDate(n.created_at, true)}</p></li>)}</ul>
          </Card>
        </div>
      </div>
      <div aria-hidden className="print-only print-area"><div className="inv-sheet">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={biz.logo || '/brand/logo-dark.png'} alt="" className="mb-8 h-12 w-auto self-start object-contain" /><RequestSheet r={r} facts={facts} />
      </div></div>
    </>
  );
}
