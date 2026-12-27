import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { parseId, readJson } from '@/lib/server/admin-resource';
import { ownBooking } from '@/lib/server/scope';
import { hideInvoice, releaseInvoice } from '@/lib/server/booking-stay';

/** POST { show: true | false }: the guest's own page shows the invoice, or hides it again. */
export function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await adminGuard(req, can.manageBookings);
    if (!can.editBookings(user) && !can.verifyPayments(user)) throw new HttpError(403, 'Only admins, reservations and accounts can show the invoice to the guest.');
    const id = parseId((await params).id);
    await ownBooking(user, id);
    const b = await readJson(req);
    if (b.show === false) { await hideInvoice(id, user.id); await logActivity(user.id, 'hide_invoice', 'booking', String(id)); return json({ ok: true }); }
    const r = await releaseInvoice(id, user.id);
    await logActivity(user.id, 'show_invoice', 'booking', String(id));
    return json({ ok: true, ...r });
  });
}
