import { execute, queryOne } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';
import { PRIORITIES, taskComment } from '@/lib/server/team';
import { notifyPerson } from '@/lib/server/booking-alerts';
import { cleanText } from '@/lib/server/sanitize';

/** Create a task. Head team (owner/admin) can give tasks to anyone; others only to themselves. */
export function POST(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.team);
    const b = await readJson(req);
    const title = cleanText(String(b.title || ''), 255).trim();
    if (title.length < 3) throw new HttpError(422, 'Write a short title (at least 3 characters).');
    const to = b.assigned_to === null || b.assigned_to === '' || b.assigned_to === undefined ? user.id : Number(b.assigned_to);
    if (to !== user.id && !can.assignTasks(user.role)) throw new HttpError(403, 'Only the owner or an admin can give tasks to other people.');
    if (!(await queryOne('SELECT id FROM users WHERE id = ? AND is_active = 1', [to]))) throw new HttpError(422, 'Choose a team member.');
    const priority = (PRIORITIES as readonly string[]).includes(b.priority) ? b.priority : 'normal';
    const due = typeof b.due_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.due_date) ? b.due_date : null;
    let linkType: string | null = null;
    let linkId: number | null = null;
    if ((b.link_type === 'booking' || b.link_type === 'enquiry') && Number(b.link_id) > 0) {
      const table = b.link_type === 'booking' ? 'bookings' : 'enquiries';
      if (!(await queryOne(`SELECT id FROM ${table} WHERE id = ?`, [Number(b.link_id)]))) throw new HttpError(422, 'Linked item not found');
      linkType = b.link_type; linkId = Number(b.link_id);
    }
    const res = await execute(
      'INSERT INTO tasks (title, details, assigned_to, created_by, priority, due_date, link_type, link_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [title, b.details ? cleanText(String(b.details), 4000) : null, to, user.id, priority, due, linkType, linkId]);
    await taskComment(res.insertId, user.id, 'Task created', 'assign');
    await notifyPerson(to, user.id, { kind: 'task', title: 'নতুন টাস্ক', body: `${title} · ${user.name} দিয়েছেন`, url: `/erp/tasks/${res.insertId}` });
    await logActivity(user.id, 'create', 'task', String(res.insertId), { title, assigned_to: to });
    return json({ ok: true, id: res.insertId });
  });
}
