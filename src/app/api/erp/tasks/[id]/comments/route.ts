import { execute, queryOne } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can } from '@/lib/server/auth';
import { parseId, readJson } from '@/lib/server/admin-resource';
import { taskNews } from '@/lib/server/booking-alerts';
import { addStatus, taskComment } from '@/lib/server/team';
import { cleanText } from '@/lib/server/sanitize';

/**
 * A progress update on a task, as often as needed: { body, progress: 0-100, done }. From the assignee, the person who
 * gave it, or the head team. The other side is told about every update.
 */
export function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await adminGuard(req, can.team);
    const id = parseId((await params).id);
    const t = await queryOne<{ title: string; assigned_to: number | null; created_by: number | null; status: string; progress: number }>('SELECT title, assigned_to, created_by, status, progress FROM tasks WHERE id = ?', [id]);
    if (!t) throw new HttpError(404, 'Task not found');
    if (!can.headTeam(user) && t.assigned_to !== user.id && t.created_by !== user.id) throw new HttpError(403, 'This task belongs to someone else.');
    const b = await readJson(req);
    const done = b.done === true;
    const text = cleanText(String(b.body || ''), 4000).trim();
    // Finished work somebody else gave goes to them for a check first.
    const hand = done && t.assigned_to === user.id && t.created_by !== user.id && !can.headTeam(user);
    if (hand && text.length < 3) throw new HttpError(422, 'Write what you did, so it can be checked.');
    const raw = done ? 100 : b.progress === undefined || b.progress === '' ? null : Number(b.progress);
    if (raw !== null && (!Number.isInteger(raw) || raw < 0 || raw > 100)) throw new HttpError(422, 'Progress: 0 to 100');
    const moved = raw !== null && raw !== Number(t.progress);
    if (!text && !moved && !done) throw new HttpError(422, 'Write what happened, or move the progress.');
    await taskComment(id, user.id, hand ? `Handed in: ${text}` : text || (done ? 'Finished' : `Progress ${raw}%`), 'comment', raw);
    const status = hand ? 'review' : done ? 'done' : t.status === 'todo' && (raw ?? 0) > 0 ? 'in_progress' : t.status;
    await execute(
      `UPDATE tasks SET progress = COALESCE(?, progress), status = ?, started_at = IF(? <> 'todo', COALESCE(started_at, NOW()), started_at), completed_at = IF(? = 'done', COALESCE(completed_at, NOW()), completed_at), submitted_at = IF(?, NOW(), submitted_at), fix_note = IF(?, NULL, fix_note), updated_at = NOW() WHERE id = ?`,
      [raw, status, status, status, hand ? 1 : 0, done ? 1 : 0, id]);
    if (status !== t.status && t.assigned_to === user.id) await addStatus(user.id, { note: `${done ? 'Finished' : 'Working on'}: ${t.title}`.slice(0, 500), task_id: id });
    await taskNews({ id, title: t.title, assigned_to: t.assigned_to, created_by: t.created_by }, user, [raw !== null && !hand ? `${raw}%` : '', hand ? `কাজ জমা দিয়েছেন: ${text}` : text || (done ? 'কাজ শেষ' : '')].filter(Boolean).join(' · '));
    return json({ ok: true });
  });
}
