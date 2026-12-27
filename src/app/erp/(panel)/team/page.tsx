import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Gauge, CalendarCheck2, ListChecks } from 'lucide-react';
import { can, requireUser } from '@/lib/server/auth';
import { query } from '@/lib/db';
import { dhakaToday, dmy } from '@/lib/dates';
import { activeStaff, attendanceToday, dayState, latestStatuses, openTasks, workload } from '@/lib/server/team';
import { StatusCard } from '@/components/admin/StatusCard';
import { StatusUpdater } from '@/components/admin/TeamAdmin';
import { Card, PageTitle, btn } from '@/components/admin/ui';
import { cn } from '@/lib/cn';

export const metadata = { title: 'Team board' };
export const dynamic = 'force-dynamic';

const GROUPS = [['working', 'Working now'], ['away', 'On leave'], ['out', 'Not in']] as const;

export default async function TeamPage() {
  const me = await requireUser(can.team);
  // Staff only see themselves; the whole board is for the manager and the owner.
  if (!can.headTeam(me)) redirect(`/erp/team/${me.id}`);
  const today = dhakaToday();
  const [staff, status, load, att, tasks, myTasks] = await Promise.all([
    activeStaff(), latestStatuses(), workload(), attendanceToday(today), openTasks(),
    query<{ id: number; title: string }>("SELECT id, title FROM tasks WHERE assigned_to = ? AND status IN ('todo','in_progress') ORDER BY id DESC LIMIT 50", [me.id]).catch(() => []),
  ]);
  const people = staff.map((u) => ({ u, st: dayState(today, status.get(u.id), att.get(u.id)) }))
    .sort((a, b) => (a.u.id === me.id ? -1 : b.u.id === me.id ? 1 : (status.get(b.u.id)?.id || 0) - (status.get(a.u.id)?.id || 0)));
  const sum = (k: 'tasks' | 'overdue') => staff.reduce((s, u) => s + (load.get(u.id)?.[k] || 0), 0);
  const stats: [string, number, string][] = [
    ['Working now', people.filter((p) => p.st.group === 'working').length, 'text-emerald-700'],
    ['On leave', people.filter((p) => p.st.group === 'away').length, 'text-amber-700'],
    ['Not in', people.filter((p) => p.st.group === 'out').length, 'text-ink-700'],
    ['Open tasks', sum('tasks'), 'text-forest-900'],
    ['Late tasks', sum('overdue'), sum('overdue') ? 'text-ember-700' : 'text-ink-700'],
  ];

  return (
    <>
      <PageTitle title="Team board" sub={`Who is in today (${dmy(today)}), where they are and what they are working on.`}
        actions={<><Link href="/erp/performance" className={btn.secondary}><Gauge className="size-4" />Results</Link><Link href="/erp/attendance" className={btn.secondary}><CalendarCheck2 className="size-4" />Attendance</Link><Link href="/erp/tasks" className={btn.secondary}><ListChecks className="size-4" />Tasks</Link></>} />

      <dl className="mb-6 grid grid-cols-2 divide-ink-100 overflow-hidden rounded-xl border border-ink-100 bg-white sm:grid-cols-5 sm:divide-x" data-testid="team-stats">
        {stats.map(([l, n, tone]) => <div key={l} className="px-4 py-3"><dt className="text-xs text-ink-500">{l}</dt><dd className={cn('text-2xl font-bold tabular-nums', tone)}>{n}</dd></div>)}
      </dl>

      <Card title="My status" className="mb-6"><StatusUpdater last={status.get(me.id)} tasks={myTasks} /></Card>

      <div className="space-y-7" data-testid="team-board">
        {GROUPS.map(([g, title]) => {
          const list = people.filter((p) => p.st.group === g);
          if (!list.length) return null;
          return (
            <section key={g} aria-labelledby={`g-${g}`}>
              <h2 id={`g-${g}`} className="mb-3 text-sm font-semibold text-ink-700">{title} <span className="ml-1 rounded-full bg-sand-200 px-2 py-0.5 text-xs">{list.length}</span></h2>
              <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {list.map(({ u, st }) => <StatusCard key={u.id} u={u} s={status.get(u.id)} st={st} load={load.get(u.id)} tasks={tasks.get(u.id)} today={today} showGps canAssign={can.assign(me)} isMe={u.id === me.id} />)}
              </ul>
            </section>
          );
        })}
        {staff.length <= 1 ? <p className="rounded-xl border border-dashed border-ink-100 bg-white p-5 text-sm text-ink-700">Only you are on the board. Add team members in <Link href="/erp/users" className="font-semibold text-forest-800 underline">Users</Link> and they appear here.</p> : null}
      </div>
    </>
  );
}
