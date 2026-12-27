import Link from 'next/link';
import { can, requireUser } from '@/lib/server/auth';
import { query } from '@/lib/db';
import { dhakaToday } from '@/lib/dates';
import { TASK_AREAS } from '@/lib/tasks';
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
  const view = sp.view === 'check' ? 'check' : sp.view === 'given' ? 'given' : sp.view === 'all' && head ? 'all' : 'mine';
  const state = sp.state === 'done' ? 'done' : sp.state === 'all' ? 'all' : 'open';
  const where: string[] = [];
  const args: (string | number)[] = [];
  if (view === 'mine') { where.push('t.assigned_to = ?'); args.push(me.id); }
  if (view === 'given') { where.push('t.created_by = ? AND (t.assigned_to IS NULL OR t.assigned_to <> ?)'); args.push(me.id, me.id); }
  if (view === 'all' && /^\d+$/.test(sp.member || '')) { where.push('t.assigned_to = ?'); args.push(Number(sp.member)); }
  if (view === 'check') { where.push("t.status = 'review'"); if (!head) { where.push('t.created_by = ?'); args.push(me.id); } }
  else if (state === 'open') where.push("t.status IN ('todo','in_progress','review')");
  if (state === 'done' && view !== 'check') where.push("t.status IN ('done','cancelled')");
  if (sp.area && TASK_AREAS[sp.area]) { where.push('t.area = ?'); args.push(sp.area); }
  if (sp.q) { where.push('t.title LIKE ?'); args.push(`%${sp.q.slice(0, 80)}%`); }
  const order = state === 'open'
    ? "FIELD(t.priority,'urgent','high','normal','low'), t.due_date IS NULL, t.due_date, t.id DESC"
    : 'COALESCE(t.completed_at, t.updated_at) DESC';
  const [rows, users, counts] = await Promise.all([
    query<TaskRow>(`${TASK_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY ${order} LIMIT 300`, args).catch(() => null),
    activeStaff().catch(() => []),
    query<{ mine: number; overdue: number; toCheck: number }>(`SELECT SUM(assigned_to = ? AND status IN ('todo','in_progress')) AS mine, SUM(assigned_to = ? AND status IN ('todo','in_progress') AND due_date < CURDATE()) AS overdue, SUM(status = 'review'${head ? '' : ' AND created_by = ?'}) AS toCheck FROM tasks`, head ? [me.id, me.id] : [me.id, me.id, me.id]).catch(() => [{ mine: 0, overdue: 0, toCheck: 0 }]),
  ]);
  const today = dhakaToday();
  const qs = (x: SP) => new URLSearchParams(Object.entries({ ...sp, ...x }).filter(([, v]) => v) as [string, string][]).toString();
  const tabs: [string, string][] = [['mine', `My tasks (${Number(counts[0]?.mine || 0)})`], ...(head || can.assign(me) || Number(counts[0]?.toCheck) ? [['check', `To check (${Number(counts[0]?.toCheck || 0)})`] as [string, string]] : []), ['given', 'Given by me'], ...(head ? [['all', 'Whole team'] as [string, string]] : [])];

  return (
    <>
      <PageTitle title="Tasks" sub={can.assign(me) ? 'Give work, follow it, and check what people hand in under “To check”. Each person sees only their own list.' : 'Work given to you. Press Start when you begin and hand it in when finished; you hear back if something has to change.'}
        actions={head ? <Link href="/erp/team" className={btn.secondary}>Team board</Link> : undefined} />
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
        {view === 'check' ? null : <select name="state" defaultValue={state} aria-label="Status" className={`${inputCls} w-auto!`}><option value="open">Open</option><option value="done">Done & cancelled</option><option value="all">All</option></select>}
        {view === 'all' ? (
          <select name="member" defaultValue={sp.member || ''} aria-label="Team member" className={`${inputCls} w-auto!`}>
            <option value="">Everyone</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        ) : null}
        <select name="area" defaultValue={sp.area || ''} aria-label="Part of the office" className={`${inputCls} w-auto!`}><option value="">Every part</option>{Object.entries(TASK_AREAS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <input name="q" defaultValue={sp.q} placeholder="Search tasks…" aria-label="Search tasks" className={`${inputCls} max-w-xs`} />
        <button className={btn.secondary}>Filter</button>
      </form>
      {Number(counts[0]?.overdue) && view === 'mine' ? <p className="mb-3 rounded-lg bg-ember-50 px-4 py-2 text-sm font-semibold text-ember-700">{counts[0].overdue} of your tasks are overdue.</p> : null}
      {rows?.length ? (
        <ul className="overflow-hidden rounded-xl border border-ink-100 bg-white" data-testid="task-list">
          {rows.map((t) => <TaskLine key={t.id} t={t} today={today} showAssignee={view !== 'mine'} canUpdate={t.assigned_to === me.id} me={me.id} head={head} />)}
        </ul>
      ) : rows ? <Empty>{view === 'check' ? 'Nothing to check. Work people hand in shows up here.' : state === 'open' ? 'No open tasks here.' : 'Nothing here yet.'}</Empty> : null}
    </>
  );
}
