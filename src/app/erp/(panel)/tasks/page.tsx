import Link from 'next/link';
import { can, requireUser } from '@/lib/server/auth';
import { query } from '@/lib/db';
import { dhakaToday } from '@/lib/dates';
import { activeStaff } from '@/lib/server/team';
import { NewTask } from '@/components/admin/TeamAdmin';
import { TASK_SELECT, TaskLine, type TaskRow } from '@/components/admin/team-ui';
import { Empty, PageTitle, btn, inputCls } from '@/components/admin/ui';

export const metadata = { title: 'Tasks' };
type SP = Record<string, string | undefined>;

export default async function TasksPage({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireUser(can.team);
  const head = can.headTeam(me);
  const sp = await searchParams;
  // Staff see their own tasks and the ones they gave; the head team sees everyone's.
  const view = sp.view === 'given' ? 'given' : sp.view === 'all' && head ? 'all' : 'mine';
  const state = sp.state === 'done' ? 'done' : sp.state === 'all' ? 'all' : 'open';
  const where: string[] = [];
  const args: (string | number)[] = [];
  if (view === 'mine') { where.push('t.assigned_to = ?'); args.push(me.id); }
  if (view === 'given') { where.push('t.created_by = ? AND (t.assigned_to IS NULL OR t.assigned_to <> ?)'); args.push(me.id, me.id); }
  if (view === 'all' && /^\d+$/.test(sp.member || '')) { where.push('t.assigned_to = ?'); args.push(Number(sp.member)); }
  if (state === 'open') where.push("t.status IN ('todo','in_progress')");
  if (state === 'done') where.push("t.status IN ('done','cancelled')");
  if (sp.q) { where.push('t.title LIKE ?'); args.push(`%${sp.q.slice(0, 80)}%`); }
  const order = state === 'open'
    ? "FIELD(t.priority,'urgent','high','normal','low'), t.due_date IS NULL, t.due_date, t.id DESC"
    : 'COALESCE(t.completed_at, t.updated_at) DESC';
  const [rows, users, counts] = await Promise.all([
    query<TaskRow>(`${TASK_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY ${order} LIMIT 300`, args).catch(() => null),
    activeStaff().catch(() => []),
    query<{ mine: number; overdue: number }>("SELECT SUM(assigned_to = ? AND status IN ('todo','in_progress')) AS mine, SUM(assigned_to = ? AND status IN ('todo','in_progress') AND due_date < CURDATE()) AS overdue FROM tasks", [me.id, me.id]).catch(() => [{ mine: 0, overdue: 0 }]),
  ]);
  const today = dhakaToday();
  const qs = (x: SP) => new URLSearchParams(Object.entries({ ...sp, ...x }).filter(([, v]) => v) as [string, string][]).toString();
  const tabs: [string, string][] = [['mine', `My tasks (${Number(counts[0]?.mine || 0)})`], ['given', 'Given by me'], ...(head ? [['all', 'Whole team'] as [string, string]] : [])];

  return (
    <>
      <PageTitle title="Tasks" sub={can.assign(me) ? 'Give work to the team, set a due date and follow progress. Each person sees their own list.' : 'Work given to you. Start a task when you begin and mark it done when finished; your status on the team board updates by itself.'}
        actions={<Link href="/erp/team" className={btn.secondary}>Team board</Link>} />
      {rows === null ? <p className="mb-4 rounded-lg bg-amber-50 p-4 text-sm text-amber-800">Import database/migrations/008_tasks_team.sql to turn on tasks.</p> : null}
      <div className="mb-5"><NewTask users={users.map((u) => ({ id: u.id, name: u.name }))} me={me.id} canAssign={can.assign(me)} key={sp.for || ''} forUser={users.some((u) => String(u.id) === sp.for) && (can.assign(me) || sp.for === String(me.id)) ? Number(sp.for) : undefined} /></div>
      <nav className="mb-3 flex flex-wrap gap-2" aria-label="Whose tasks">
        {tabs.map(([k, l]) => (
          <Link key={k} href={`/erp/tasks?${qs({ view: k, member: '' })}`} aria-current={view === k ? 'true' : undefined}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold ${view === k ? 'bg-forest-800 text-white' : 'bg-white text-ink-700 ring-1 ring-ink-100'}`}>{l}</Link>
        ))}
      </nav>
      <form className="mb-4 flex flex-wrap items-end gap-2" role="search">
        <input type="hidden" name="view" value={view} />
        <select name="state" defaultValue={state} aria-label="Status" className={`${inputCls} w-auto`}><option value="open">Open</option><option value="done">Done & cancelled</option><option value="all">All</option></select>
        {view === 'all' ? (
          <select name="member" defaultValue={sp.member || ''} aria-label="Team member" className={`${inputCls} w-auto`}>
            <option value="">Everyone</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        ) : null}
        <input name="q" defaultValue={sp.q} placeholder="Search tasks…" aria-label="Search tasks" className={`${inputCls} max-w-xs`} />
        <button className={btn.secondary}>Filter</button>
      </form>
      {Number(counts[0]?.overdue) && view === 'mine' ? <p className="mb-3 rounded-lg bg-ember-50 px-4 py-2 text-sm font-semibold text-ember-700">{counts[0].overdue} of your tasks are overdue.</p> : null}
      {rows?.length ? (
        <ul className="overflow-hidden rounded-xl border border-ink-100 bg-white" data-testid="task-list">
          {rows.map((t) => <TaskLine key={t.id} t={t} today={today} showAssignee={view !== 'mine'} canUpdate={head || t.assigned_to === me.id || view === 'given'} />)}
        </ul>
      ) : rows ? <Empty>{state === 'open' ? 'No open tasks here.' : 'Nothing here yet.'}</Empty> : null}
    </>
  );
}
