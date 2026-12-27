import { execute, queryOne } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { parseId, readJson } from '@/lib/server/admin-resource';
import { addStatus, PRIORITIES, TASK_STATUS_LABEL, TASK_STATUSES, taskComment } from '@/lib/server/team';
import { notifyPerson, taskNews } from '@/lib/server/booking-alerts';
import { cleanText } from '@/lib/server/sanitize';

type Task = { id: number; title: string; assigned_to: number | null; created_by: number | null; status: string };

async function load(id: number) {
  const t = await queryOne<Task>('SELECT id, title, assigned_to, created_by, status FROM tasks WHERE id = ?', [id]);
  if (!t) throw new HttpError(404, 'Task not found');
  return t;
}

/**
 * The assignee updates the status; the head team (or whoever created it) can also edit,
 * reassign and change priority or due date.
 */
export function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await adminGuard(req, can.team);
    const id = parseId((await params).id);
    const t = await load(id);
    const head = can.assignTasks(user.role);
    const mine = t.assigned_to === user.id;
    const owner = head || t.created_by === user.id;
    if (!mine && !owner) throw new HttpError(403, 'This task belongs to someone else.');
    const b = await readJson(req);
    const sets: string[] = [];
    const vals: (string | number | null)[] = [];

    if (b.status !== undefined) {
      if (!(TASK_STATUSES as readonly string[]).includes(b.status)) throw new HttpError(422, 'Invalid status');
      if (b.status !== t.status) {
        sets.push('status = ?'); vals.push(b.status);
        if (b.status === 'in_progress') sets.push('started_at = COALESCE(started_at, NOW())');
        sets.push(b.status === 'done' ? 'completed_at = NOW(), progress = 100' : 'completed_at = NULL');
      }
    }
    if (owner) {
      if (b.title !== undefined) { const v = cleanText(String(b.title), 255).trim(); if (v.length < 3) throw new HttpError(422, 'Title is too short'); sets.push('title = ?'); vals.push(v); }
      if (b.details !== undefined) { sets.push('details = ?'); vals.push(b.details ? cleanText(String(b.details), 4000) : null); }
      if (b.priority !== undefined) { if (!(PRIORITIES as readonly string[]).includes(b.priority)) throw new HttpError(422, 'Invalid priority'); sets.push('priority = ?'); vals.push(b.priority); }
      if (b.due_date !== undefined) { const v = typeof b.due_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.due_date) ? b.due_date : null; sets.push('due_date = ?'); vals.push(v); }
      if (b.assigned_to !== undefined) {
        const to = Number(b.assigned_to);
        if (to !== user.id && !head) throw new HttpError(403, 'Only the owner or an admin can give tasks to other people.');
        const u = await queryOne<{ name: string }>('SELECT name FROM users WHERE id = ? AND is_active = 1', [to]);
        if (!u) throw new HttpError(422, 'Choose a team member.');
        if (to !== t.assigned_to) { sets.push('assigned_to = ?'); vals.push(to); await taskComment(id, user.id, `Reassigned to ${u.name}`, 'assign'); await notifyPerson(to, user.id, { kind: 'task', title: 'নতুন টাস্ক', body: `${t.title} · ${user.name} দিয়েছেন`, url: `/erp/tasks/${id}` }); }
      }
    } else if (['title', 'details', 'priority', 'due_date', 'assigned_to'].some((k) => b[k] !== undefined)) {
      throw new HttpError(403, 'Only the person who gave this task can change it. You can update its status and add notes.');
    }
    if (!sets.length) return json({ ok: true });
    await execute(`UPDATE tasks SET ${sets.join(', ')} WHERE id = ?`, [...vals, id]);
    if (b.status !== undefined && b.status !== t.status) {
      await taskComment(id, user.id, `Status: ${TASK_STATUS_LABEL[t.status]} → ${TASK_STATUS_LABEL[b.status]}`, 'status');
      await taskNews(t, user, TASK_STATUS_LABEL[b.status]);
      // Starting or finishing a task also updates the person's live status for the team board.
      if (mine && b.status === 'in_progress') await addStatus(user.id, { note: `Working on: ${t.title}`.slice(0, 500), task_id: id });
      if (mine && b.status === 'done') await addStatus(user.id, { note: `Finished: ${t.title}`.slice(0, 500), task_id: id });
    }
    await logActivity(user.id, 'update', 'task', String(id), b);
    return json({ ok: true });
  });
}

export function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await adminGuard(req, can.team);
    const id = parseId((await params).id);
    const t = await load(id);
    if (!can.assignTasks(user.role) && t.created_by !== user.id) throw new HttpError(403, 'Only the person who gave this task can delete it.');
    await execute('DELETE FROM tasks WHERE id = ?', [id]);
    await logActivity(user.id, 'delete', 'task', String(id), { title: t.title });
    return json({ ok: true });
  });
}
