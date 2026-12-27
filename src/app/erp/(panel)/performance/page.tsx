import { RangePicker, type RangeSP } from '@/components/admin/Money';
import { ScoreTable } from '@/components/admin/Scores';
import { Empty, PageTitle } from '@/components/admin/ui';
import { rangeOf } from '@/lib/server/analytics';
import { can, requireUser } from '@/lib/server/auth';
import { scores } from '@/lib/server/performance';

export const metadata = { title: 'Team results' };
export const dynamic = 'force-dynamic';

/** Everyone's results side by side. Only the super admin and people with the manager view open this. */
export default async function PerformancePage({ searchParams }: { searchParams: Promise<RangeSP> }) {
  await requireUser(can.headTeam);
  const r = rangeOf(await searchParams, 'month');
  const rows = (await scores(r.from, r.to)).sort((a, b) => b.sales - a.sales || b.closed - a.closed || b.leads - a.leads);
  return (
    <>
      <PageTitle title="Team results" sub="Who brought leads, called, closed customers and received money. Staff see only their own numbers." />
      <div className="mb-5"><RangePicker base="/erp/performance" r={r} id="range" /></div>
      {rows.length ? <ScoreTable rows={rows} /> : <Empty>No active team members yet.</Empty>}
      <ul className="mt-4 max-w-3xl space-y-1 text-sm text-ink-500">
        <li><b className="text-ink-700">Leads:</b> enquiries and dream tours given to the person. <b className="text-ink-700">Brought:</b> the ones they wrote down themselves.</li>
        <li><b className="text-ink-700">Calls:</b> what the person wrote in their daily report. Everything else is counted by the ERP.</li>
        <li><b className="text-ink-700">Closed:</b> different customers whose booking was confirmed. <b className="text-ink-700">Sales:</b> value of the bookings they took, without cancelled ones.</li>
      </ul>
    </>
  );
}
