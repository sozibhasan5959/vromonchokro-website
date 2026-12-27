import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { parseId } from '@/lib/server/admin-resource';
import { getBooking } from '@/lib/server/bookings';
import { ownBooking } from '@/lib/server/scope';
import { settleStay } from '@/lib/server/availability';

/** Try again to check the partner sheet and write this room booking into it. */
export function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await adminGuard(req, can.editBookings);
    const id = parseId((await params).id);
    const b = await ownBooking(user, id);
    if (!b.room_id) throw new HttpError(404, 'Not a room booking');
    if (!['failed', 'conflict'].includes(b.sheet_status)) throw new HttpError(409, 'Nothing to retry');
    await settleStay(id, 'retry');
    await logActivity(user.id, 'retry', 'booking_sheet', String(id));
    const after = await getBooking(id);
    return json({ ok: after?.sheet_status === 'done', sheet_status: after?.sheet_status, sheet_error: after?.sheet_error });
  });
}
