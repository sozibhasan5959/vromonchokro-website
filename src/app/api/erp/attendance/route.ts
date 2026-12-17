import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';
import { clientIp } from '@/lib/server/request';
import { checkIn, checkOut, clearDay, setDay, type AttStatus } from '@/lib/server/attendance';

/**
 * POST { action: 'in' | 'out' }: any signed-in staff member, for themselves only.
 * POST { action: 'set' | 'clear', user_id, day, ... }: admins correct the record (leave, absent, times).
 */
export function POST(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req);
    const b = await readJson(req);
    switch (b.action) {
      case 'in': {
        const row = await checkIn(user.id, await clientIp());
        await logActivity(user.id, 'check_in', 'attendance', String(row?.id));
        return json({ ok: true, row });
      }
      case 'out': return json({ ok: true, row: await checkOut(user.id) });
      case 'set':
      case 'clear': {
        if (!can.assignTasks(user.role)) throw new HttpError(403, 'Only admins can change attendance');
        const uid = Number(b.user_id);
        if (!Number.isInteger(uid) || uid <= 0) throw new HttpError(422, 'Choose a staff member');
        if (b.action === 'clear') await clearDay(uid, String(b.day));
        else await setDay(uid, String(b.day), { status: b.status as AttStatus, check_in: b.check_in, check_out: b.check_out, note: b.note }, user.id);
        await logActivity(user.id, 'update', 'attendance', `${uid}:${b.day}`, { status: b.status });
        return json({ ok: true });
      }
      default: throw new HttpError(400, 'Unknown action');
    }
  });
}
