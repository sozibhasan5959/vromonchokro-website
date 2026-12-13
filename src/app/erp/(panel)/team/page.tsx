import Link from 'next/link';
import { can, requireUser } from '@/lib/server/auth';
import { query } from '@/lib/db';
import { activeStaff, latestStatuses, workload } from '@/lib/server/team';
import { StatusCard } from '@/components/admin/StatusCard';
import { StatusUpdater } from '@/components/admin/TeamAdmin';
import { PRESENCE_OPTIONS } from '@/components/admin/presence';
import { Card, PageTitle, btn } from '@/components/admin/ui';

export const metadata = { title: 'Team board' };
export const dynamic = 'force-dynamic';

export default async function TeamPage() {
  const me = await requireUser(can.team);
  const head = can.assignTasks(me.role);
  const [staff, status, load, myTasks] = await Promise.all([
    activeStaff(), latestStatuses(), workload(),
    query<{ id: number; title: string }>("SELECT id, title FROM tasks WHERE assigned_to = ? AND status IN ('todo','in_progress') ORDER BY id DESC LIMIT 50", [me.id]).catch(() => []),
  ]);
  const mine = status.get(me.id);
  const counts = PRESENCE_OPTIONS.map((p) => [p, staff.filter((u) => status.get(u.id)?.presence === p.v).length] as const).filter(([, n]) => n);
  // Me first, then people who updated most recently.
  const sorted = [...staff].sort((a, b) => (a.id === me.id ? -1 : b.id === me.id ? 1 : (status.get(b.id)?.id || 0) - (status.get(a.id)?.id || 0)));

  return (
    <>
      <PageTitle title="Team board" sub="Where everyone is and what they are working on, updated by each person from phone or computer." actions={<Link href="/erp/tasks" className={btn.secondary}>Tasks</Link>} />
      <Card title="My status" className="mb-6"><StatusUpdater last={mine} tasks={myTasks} /></Card>
      {counts.length ? (
        <p className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-700">{counts.map(([p, n]) => <span key={p.v}><b>{n}</b> {p.l.toLowerCase()}</span>)}</p>
      ) : null}
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" data-testid="team-board">
        {sorted.map((u) => <StatusCard key={u.id} u={u} s={status.get(u.id)} load={load.get(u.id)} showGps={head || u.id === me.id} />)}
      </ul>
    </>
  );
}
