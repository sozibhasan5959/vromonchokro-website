import { queryOne } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can } from '@/lib/server/auth';
import { parseId, readJson } from '@/lib/server/admin-resource';
import { taskComment } from '@/lib/server/team';
import { cleanText } from '@/lib/server/sanitize';

/** Progress notes on a task, from the assignee, the person who gave it, or the head team. */
export function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await adminGuard(req, can.team);
    const id = parseId((await params).id);
    const t = await queryOne<{ assigned_to: number | null; created_by: number | null }>('SELECT assigned_to, created_by FROM tasks WHERE id = ?', [id]);
    if (!t) throw new HttpError(404, 'Task not found');
    if (!can.assignTasks(user.role) && t.assigned_to !== user.id && t.created_by !== user.id) throw new HttpError(403, 'This task belongs to someone else.');
    const body = cleanText(String((await readJson(req)).body || ''), 4000).trim();
    if (!body) throw new HttpError(422, 'Write a note first.');
    await taskComment(id, user.id, body);
    return json({ ok: true });
  });
}
