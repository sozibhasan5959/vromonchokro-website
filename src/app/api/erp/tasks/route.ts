import { execute, queryOne } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';
import { PRIORITIES, taskComment } from '@/lib/server/team';
import { notifyPerson } from '@/lib/server/booking-alerts';
import { ownBooking, ownEnquiry } from '@/lib/server/scope';
import { TASK_AREAS } from '@/lib/tasks';
import { cleanText } from '@/lib/server/sanitize';

/** Create a task. People with the "Give work to others" permission can give tasks to anyone; others only to themselves. */
export function POST(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.team);
    const b = await readJson(req);
    const title = cleanText(String(b.title || ''), 255).trim();
    if (title.length < 3) throw new HttpError(422, 'Write a short title (at least 3 characters).');
    const to = b.assigned_to === null || b.assigned_to === '' || b.assigned_to === undefined ? user.id : Number(b.assigned_to);
    if (to !== user.id && !can.assign(user)) throw new HttpError(403, 'You can only add tasks for yourself.');
    if (!(await queryOne('SELECT id FROM users WHERE id = ? AND is_active = 1', [to]))) throw new HttpError(422, 'Choose a team member.');
    const priority = (PRIORITIES as readonly string[]).includes(b.priority) ? b.priority : 'normal';
    const due = typeof b.due_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.due_date) ? b.due_date : null;
    let linkType: string | null = null;
    let linkId: number | null = null;
    if ((b.link_type === 'booking' || b.link_type === 'enquiry') && Number(b.link_id) > 0) {
      await (b.link_type === 'booking' ? ownBooking : ownEnquiry)(user, Number(b.link_id));
      linkType = b.link_type; linkId = Number(b.link_id);
    }
    const res = await execute(
      'INSERT INTO tasks (title, details, assigned_to, created_by, priority, due_date, link_type, link_id, area) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [title, b.details ? cleanText(String(b.details), 4000) : null, to, user.id, priority, due, linkType, linkId, TASK_AREAS[b.area] ? b.area : null]);
    await taskComment(res.insertId, user.id, 'Task created', 'assign');
    await notifyPerson(to, user.id, { kind: 'task', title: 'নতুন টাস্ক', body: `${title} · ${user.name} দিয়েছেন`, url: `/erp/tasks/${res.insertId}` });
    await logActivity(user.id, 'create', 'task', String(res.insertId), { title, assigned_to: to });
    return json({ ok: true, id: res.insertId });
  });
}
