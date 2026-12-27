import Link from 'next/link';
import { notFound } from 'next/navigation';
import { query } from '@/lib/db';
import { can, requireUser } from '@/lib/server/auth';
import { ownPlan } from '@/lib/server/scope';
import { planBusiness, planMessage, planUrl } from '@/lib/server/dream';
import { DreamBadge } from '@/components/admin/DreamBadge';
import { PlanBuilder } from '@/components/admin/PlanBuilder';
import { fmtDate, PageTitle } from '@/components/admin/ui';

export const metadata = { title: 'Tour plan' };

export default async function PlanPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser(can.customTours);
  const id = Number((await params).id);
  const p = Number.isInteger(id) && id > 0 ? await ownPlan(me, id).catch(() => null) : null;
  if (!p) notFound();
  const [bn, en, tours, places] = await Promise.all([
    planBusiness('bn'), planBusiness('en'),
    query<{ id: number; title: string }>("SELECT id, COALESCE(NULLIF(title_bn, ''), title_en) AS title FROM tours WHERE status <> 'archived' ORDER BY id DESC LIMIT 300"),
    query<{ name: string; image: string }>("SELECT COALESCE(NULLIF(name_en, ''), name_bn) AS name, cover_image AS image FROM destinations WHERE cover_image IS NOT NULL AND cover_image <> '' ORDER BY sort_order, id LIMIT 40"),
  ]);
  const when = [p.sent_at ? `sent ${fmtDate(p.sent_at, true)}` : '', p.viewed_at ? `opened by the guest ${fmtDate(p.viewed_at, true)}` : '', p.accepted_at ? `agreed ${fmtDate(p.accepted_at, true)}` : ''].filter(Boolean).join(', ');
  return (
    <>
      <PageTitle title={`Tour plan ${p.plan_no}`} sub={<span className="flex flex-wrap items-center gap-2"><DreamBadge value={p.status} />{when}{p.request_id ? <Link href={`/erp/custom-tours/${p.request_id}`} className="font-semibold text-forest-800 hover:underline">Open the guest&apos;s request</Link> : null}</span>} />
      <PlanBuilder key={p.id} plan={{ id: p.id, plan_no: p.plan_no, status: p.status, lang: p.lang, name: p.name, phone: p.phone, title: p.title, data: p.data, valid_until: p.valid_until, booking_id: p.booking_id, request_id: p.request_id, date: String(p.created_at).slice(0, 10) }}
        business={{ bn, en }} url={planUrl(p)} message={planMessage({ ...p, name: '{name}', title: '{title}' }, (p.lang === 'bn' ? bn : en).name)} tours={tours} places={places} canBook={can.manageBookings(me)} canDelete={can.deleteBookings(me)} />
    </>
  );
}
