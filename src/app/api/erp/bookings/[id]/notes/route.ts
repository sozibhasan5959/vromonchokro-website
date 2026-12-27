import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can } from '@/lib/server/auth';
import { parseId, readJson } from '@/lib/server/admin-resource';
import { addBookingNote } from '@/lib/server/bookings';
import { claim, ownBooking } from '@/lib/server/scope';

export function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await adminGuard(req, can.manageBookings);
    const id = parseId((await params).id);
    const { note } = await readJson(req);
    if (typeof note !== 'string' || !note.trim()) throw new HttpError(422, 'Write a note first');
    await claim(user, 'booking', await ownBooking(user, id));
    await addBookingNote(id, user.id, note);
    return json({ ok: true }, 201);
  });
}
