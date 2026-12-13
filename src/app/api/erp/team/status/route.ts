import { queryOne } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';
import { addStatus, PRESENCE, type Presence } from '@/lib/server/team';
import { cleanText } from '@/lib/server/sanitize';

/** A staff member posts where they are and what they are doing. Always for themselves. */
export function POST(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.team);
    const b = await readJson(req);
    if (!(PRESENCE as readonly string[]).includes(b.presence)) throw new HttpError(422, 'Choose where you are.');
    const lat = b.lat === undefined || b.lat === null || b.lat === '' ? null : Number(b.lat);
    const lng = b.lng === undefined || b.lng === null || b.lng === '' ? null : Number(b.lng);
    if ((lat === null) !== (lng === null) || (lat !== null && (!(Math.abs(lat) <= 90) || !(Math.abs(lng!) <= 180)))) throw new HttpError(422, 'Invalid location');
    let taskId: number | null = null;
    if (Number(b.task_id) > 0) {
      const t = await queryOne<{ id: number }>("SELECT id FROM tasks WHERE id = ? AND assigned_to = ?", [Number(b.task_id), user.id]).catch(() => null);
      taskId = t?.id ?? null;
    }
    await addStatus(user.id, {
      presence: b.presence as Presence,
      location: b.location ? cleanText(String(b.location), 160) : null,
      note: b.note ? cleanText(String(b.note), 500) : null,
      task_id: taskId, lat, lng,
    });
    await logActivity(user.id, 'status', 'user', String(user.id), { presence: b.presence });
    return json({ ok: true });
  });
}
