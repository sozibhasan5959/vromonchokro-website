import Link from 'next/link';
import { query } from '@/lib/db';
import { can, type SessionUser } from '@/lib/server/auth';
import { dhakaToday } from '@/lib/dates';
import { activeStaff, ago, latestStatuses } from '@/lib/server/team';
import { Avatar } from './TeamAdmin';
import { presenceOf } from './presence';
import { Chip, TASK_SELECT, TaskLine, type TaskRow } from './team-ui';

/** Dashboard strip: my status and open tasks; for the head team, everyone's live status. */
export async function TeamToday({ me }: { me: SessionUser }) {
  const head = can.assignTasks(me.role);
  const [tasks, status, staff] = await Promise.all([
    query<TaskRow>(`${TASK_SELECT} WHERE t.assigned_to = ? AND t.status IN ('todo','in_progress') ORDER BY FIELD(t.priority,'urgent','high','normal','low'), t.due_date IS NULL, t.due_date LIMIT 6`, [me.id]).catch(() => null),
    latestStatuses(),
    head ? activeStaff() : Promise.resolve([]),
  ]);
  if (tasks === null) return null;
  const mine = status.get(me.id);
  const p = presenceOf(mine?.presence);
  return (
    <section className={`mb-6 grid gap-6 ${head ? 'xl:grid-cols-2' : ''}`} data-testid="team-today">
      <div className="rounded-xl border border-ink-100 bg-white p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-500">My work</h2>
          <span className="flex items-center gap-2 text-sm">{p ? <Chip tone={p.tone}>{p.l}</Chip> : <span className="text-ink-500">Status not set</span>}<Link href="/erp/team" className="font-semibold text-forest-800 underline">Update status</Link></span>
        </div>
        {tasks.length ? <ul className="-mx-5 border-t border-ink-100">{tasks.map((t) => <TaskLine key={t.id} t={t} today={dhakaToday()} showAssignee={false} />)}</ul> : <p className="text-sm text-ink-500">No open tasks. <Link href="/erp/tasks" className="text-forest-800 underline">See tasks</Link></p>}
      </div>
      {head ? (
        <div className="rounded-xl border border-ink-100 bg-white p-5">
          <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold uppercase tracking-wide text-ink-500">Team right now</h2><Link href="/erp/team" className="text-sm font-semibold text-forest-800 underline">Team board</Link></div>
          <ul className="space-y-2.5">
            {staff.map((u) => {
              const s = status.get(u.id);
              const sp = presenceOf(s?.presence);
              return (
                <li key={u.id} className="flex items-center gap-3 text-sm">
                  <Avatar src={u.avatar} name={u.name} size="sm" />
                  <Link href={`/erp/team/${u.id}`} className="w-28 shrink-0 truncate font-semibold text-ink-900 hover:underline">{u.name}</Link>
                  {sp ? <Chip tone={sp.tone}>{sp.l}</Chip> : <Chip tone="bg-ink-100 text-ink-500">No update</Chip>}
                  <span className="min-w-0 flex-1 truncate text-ink-700">{s?.note || s?.location || ''}</span>
                  <span className="hidden shrink-0 text-xs text-ink-500 sm:inline">{s ? ago(s.created_at) : ''}</span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
