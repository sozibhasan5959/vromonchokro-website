import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';
import { bookingScope } from '@/lib/server/scope';
import { feedFor, markSeen, sweepTelegram } from '@/lib/server/booking-alerts';

/** GET: alerts this person has not been shown yet. POST { seen: id }: shown up to that alert. */
export function GET(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.team);
    void sweepTelegram().catch(() => {});
    return json(await feedFor(user.id, can.manageBookings(user) ? bookingScope(user) : null));
  });
}

export function POST(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.team);
    const b = await readJson(req);
    const id = Number(b.seen);
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(422, 'Which alert?');
    await markSeen(user.id, id);
    return json({ ok: true });
  });
}
