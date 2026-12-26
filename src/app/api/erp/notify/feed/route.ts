import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';
import { feedFor, markSeen, sweepTelegram } from '@/lib/server/booking-alerts';

/** GET: bookings this person has not been shown yet. POST { seen: id }: shown up to that booking. */
export function GET(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.manageBookings);
    void sweepTelegram().catch(() => {});
    return json(await feedFor(user.id));
  });
}

export function POST(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.manageBookings);
    const b = await readJson(req);
    const id = Number(b.seen);
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(422, 'Which booking?');
    await markSeen(user.id, id);
    return json({ ok: true });
  });
}
