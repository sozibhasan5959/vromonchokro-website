import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can } from '@/lib/server/auth';
import { parseId, readJson } from '@/lib/server/admin-resource';
import { addBookingNote, getBooking } from '@/lib/server/bookings';

export function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await adminGuard(req, can.manageBookings);
    const id = parseId((await params).id);
    const { note } = await readJson(req);
    if (typeof note !== 'string' || !note.trim()) throw new HttpError(422, 'Write a note first');
    if (!(await getBooking(id))) throw new HttpError(404, 'Not found');
    await addBookingNote(id, user.id, note);
    return json({ ok: true }, 201);
  });
}
