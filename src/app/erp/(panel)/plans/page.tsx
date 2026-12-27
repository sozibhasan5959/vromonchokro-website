import Link from 'next/link';
import { query } from '@/lib/db';
import { can, requireUser } from '@/lib/server/auth';
import { dmy } from '@/lib/dates';
import { PLAN_STATUS } from '@/lib/dream';
import { DreamBadge } from '@/components/admin/DreamBadge';
import { planScope } from '@/lib/server/scope';
import { BulkDelete, Pick, PickAll } from '@/components/admin/BulkDelete';
import { NewPlanButton } from '@/components/admin/PlanBuilder';
import { btn, Empty, fmtDate, inputCls, PageTitle, Pager } from '@/components/admin/ui';

export const metadata = { title: 'Tour plans & quotations' };
type SP = Record<string, string | undefined>;
const PER = 40;

export default async function PlansPage({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireUser(can.customTours);
  const canDelete = can.deleteBookings(me);
  const sp = await searchParams;
  const w = [planScope(me)], p: (string | number)[] = [];
  if (sp.status && PLAN_STATUS[sp.status]) { w.push('p.status = ?'); p.push(sp.status); }
  if (sp.q) { w.push('(p.name LIKE ? OR p.phone LIKE ? OR p.plan_no LIKE ? OR p.title LIKE ?)'); p.push(...Array(4).fill(`%${sp.q.replace(/[%_\\]/g, '\\$&')}%`)); }
  const [{ n }] = await query<{ n: number }>(`SELECT COUNT(*) AS n FROM tour_plans p WHERE ${w.join(' AND ')}`, p);
  const pages = Math.max(1, Math.ceil(Number(n) / PER)), page = Math.min(pages, Math.max(1, Number(sp.page) || 1));
  const rows = await query<{ id: number; plan_no: string; title: string; name: string; phone: string; status: string; total: string; valid_until: string | null; viewed_at: string | null; updated_at: string; by_name: string | null }>(
    `SELECT p.id, p.plan_no, p.title, p.name, p.phone, p.status, p.total, p.valid_until, p.viewed_at, p.updated_at, u.name AS by_name FROM tour_plans p LEFT JOIN users u ON u.id = p.updated_by WHERE ${w.join(' AND ')} ORDER BY p.id DESC LIMIT ${PER} OFFSET ${(page - 1) * PER}`, p);
  const qs = (x: SP) => new URLSearchParams(Object.entries({ ...sp, ...x }).filter(([, v]) => v) as [string, string][]).toString();
  return (
    <>
      <PageTitle title="Tour plans & quotations" sub="A plan with prices for one guest, as a PDF and as a link. Copy an old plan to make the next one faster." actions={<NewPlanButton label="New tour plan" />} />
      <form role="search" className="mb-4 flex flex-wrap gap-2"><input name="q" defaultValue={sp.q} placeholder="Guest, phone, title, number…" aria-label="Search" className={`${inputCls} max-w-xs`} /><select name="status" defaultValue={sp.status || ''} aria-label="Status" className={`${inputCls} w-auto!`}><option value="">All</option>{Object.entries(PLAN_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><button className={btn.secondary}>Search</button></form>
      {rows.length ? (
        <BulkDelete type="plans" ids={rows.map((r) => Number(r.id))} enabled={canDelete}>
        <div className="overflow-x-auto rounded-xl border border-ink-100 bg-white"><table className="w-full min-w-[720px] text-sm">
          <thead className="border-b border-ink-100 text-left text-ink-500"><tr>{canDelete ? <th className="w-8 py-3 pl-4"><PickAll /></th> : null}{['Plan', 'Guest', 'Total', 'Price holds until', 'Last change', 'Status'].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr></thead>
          <tbody>{rows.map((r) => <tr key={r.id} className="border-t border-ink-100 hover:bg-sand-100/40">
            {canDelete ? <td className="py-3 pl-4"><Pick id={Number(r.id)} label={r.plan_no} /></td> : null}
            <td className="px-4 py-3"><Link href={`/erp/plans/${r.id}`} className="font-semibold text-forest-800 hover:underline">{r.title}</Link><div className="text-xs text-ink-500">{r.plan_no}</div></td>
            <td className="px-4 py-3">{r.name || 'No name yet'}<div className="text-xs text-ink-500">{r.phone}</div></td>
            <td className="px-4 py-3 font-semibold tabular-nums">৳{Number(r.total).toLocaleString('en-IN')}</td>
            <td className="px-4 py-3">{dmy(r.valid_until) || 'No limit'}</td>
            <td className="px-4 py-3">{fmtDate(r.updated_at, true)}<div className="text-xs text-ink-500">{r.by_name}</div></td>
            <td className="px-4 py-3"><DreamBadge value={r.status} />{r.viewed_at && r.status === 'sent' ? <div className="mt-1 text-xs text-ink-500">Opened by the guest</div> : null}</td>
          </tr>)}</tbody></table></div>
        </BulkDelete>
      ) : <Empty>{sp.q || sp.status ? 'No plan matches.' : 'No tour plan yet. Start an empty one, or open a dream tour request and make it from there.'}</Empty>}
      <Pager page={page} pages={pages} href={(x) => `/erp/plans?${qs({ page: String(x) })}`} />
    </>
  );
}
