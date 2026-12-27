import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';
import { clientIp } from '@/lib/server/request';
import { checkIn, checkOut, clearDay, coordsFrom, officePlace, ping, readPos, setDay, setOfficePlace, type AttStatus } from '@/lib/server/attendance';

/**
 * POST { action: 'in' | 'out' | 'ping', pos: { lat, lng, accuracy } }: any signed-in staff member, for themselves only.
 * POST { action: 'office', place, radius }: admins set where the office is.
 * POST { action: 'set' | 'clear', user_id, day, ... }: admins correct the record (leave, absent, times).
 */
export function POST(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req);
    const b = await readJson(req);
    switch (b.action) {
      case 'in': {
        const row = await checkIn(user.id, await clientIp(), readPos(b.pos));
        await logActivity(user.id, 'check_in', 'attendance', String(row?.id));
        return json({ ok: true, row });
      }
      case 'out': return json({ ok: true, row: await checkOut(user.id, readPos(b.pos)) });
      case 'ping': return json({ ok: true, ...(await ping(user.id, readPos(b.pos))) });
      case 'office': {
        if (!can.assignTasks(user.role)) throw new HttpError(403, 'Only admins can set the office location');
        if (b.remove) { await setOfficePlace(null); await logActivity(user.id, 'delete', 'office_location'); return json({ ok: true, office: null }); }
        const radius = Number(b.radius);
        if (!Number.isInteger(radius) || radius < 30 || radius > 5000) throw new HttpError(422, 'Range: 30 to 5000 metres');
        const c = await coordsFrom(String(b.place || '').slice(0, 2000));
        if (!c || Math.abs(c.lat) > 90 || Math.abs(c.lng) > 180) throw new HttpError(422, 'No location found in that. In Google Maps press and hold on the office, copy the numbers (like 23.7298, 90.4126) and paste them here.');
        await setOfficePlace({ ...c, radius });
        await logActivity(user.id, 'update', 'office_location', undefined, { ...c, radius });
        return json({ ok: true, office: await officePlace() });
      }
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
