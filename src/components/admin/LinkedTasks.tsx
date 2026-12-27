import { query } from '@/lib/db';
import { can, type SessionUser } from '@/lib/server/auth';
import { dhakaToday } from '@/lib/dates';
import { activeStaff } from '@/lib/server/team';
import { NewTask } from './TeamAdmin';
import { TASK_SELECT, TaskLine, type TaskRow } from './team-ui';
import { Card } from './ui';

/** Tasks about one booking or enquiry, with a button to give a new one. */
export async function LinkedTasks({ type, id, label, me }: { type: 'booking' | 'enquiry'; id: number; label: string; me: SessionUser }) {
  const [rows, staff] = await Promise.all([
    query<TaskRow>(`${TASK_SELECT} WHERE t.link_type = ? AND t.link_id = ?${can.headTeam(me) ? '' : ` AND ${Number(me.id)} IN (t.assigned_to, t.created_by)`} ORDER BY t.status IN ('done','cancelled'), t.id DESC`, [type, id]).catch(() => null),
    activeStaff(),
  ]);
  if (rows === null) return null;
  const head = can.headTeam(me);
  return (
    <Card title={`Tasks (${rows.filter((t) => t.status === 'todo' || t.status === 'in_progress').length} open)`}>
      {rows.length ? <ul className="-mx-5 mb-4 border-y border-ink-100">{rows.map((t) => <TaskLine key={t.id} t={t} today={dhakaToday()} canUpdate={head || t.assigned_to === me.id} me={me.id} head={head} />)}</ul> : <p className="mb-3 text-sm text-ink-500">No tasks yet.</p>}
      <NewTask users={staff.filter((s) => can.assign(me) || s.id === me.id).map((s) => ({ id: s.id, name: s.name }))} me={me.id} canAssign={can.assign(me)} link={{ type, id, label }} compact />
    </Card>
  );
}
