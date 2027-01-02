import { execute, queryOne } from '@/lib/db';
import { adminGuard, handle, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { parseId } from '@/lib/server/admin-resource';
import { claim, ownEnquiry } from '@/lib/server/scope';
import { addBookingNote, createBooking, resolveBookable } from '@/lib/server/bookings';

/** Turn an enquiry into a booking (with an invoice), keeping a link both ways. */
export function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await adminGuard(req, can.manageBookings);
    const id = parseId((await params).id);
    const e = await ownEnquiry(user, id);
    if (await claim(user, 'enquiry', e)) e.assigned_to = user.id;
    const existing = await queryOne<{ id: number }>('SELECT id FROM bookings WHERE enquiry_id = ?', [id]);
    if (existing) return json({ id: existing.id });
    const slug = e.item_id && e.item_type ? (await queryOne<{ slug: string }>(`SELECT slug FROM ${e.item_type === 'tour' ? 'tours' : e.item_type === 'event' ? 'events' : e.item_type === 'visa' ? 'visas' : 'properties'} WHERE id = ?`, [e.item_id]))?.slug : null;
    const item = slug ? await resolveBookable(`${e.item_type}:${slug}`, e.locale) : null;
    const b = await createBooking({
      item, destination: item ? undefined : e.destination || e.item_title || 'Custom trip', name: e.name, phone: e.phone, email: e.email || undefined,
      check_in: e.travel_date || undefined, adults: e.adults, children: e.children + (e.infants || 0), customer_note: e.message || undefined, locale: e.locale,
      source: 'enquiry', enquiry_id: id, created_by: user.id, received_by: e.assigned_to || user.id,
    });
    if (e.assigned_to) await execute('UPDATE bookings SET assigned_to = ? WHERE id = ?', [e.assigned_to, b.id]);
    if (e.infants) await execute('UPDATE bookings SET infants = ? WHERE id = ?', [e.infants, b.id]);
    await addBookingNote(b.id, user.id, `Created from enquiry ${e.reference}${e.infants ? `. Children include ${e.infants} infant${e.infants === 1 ? '' : 's'} under 2` : ''}`);
    await execute('INSERT INTO enquiry_notes (enquiry_id, user_id, note) VALUES (?, ?, ?)', [id, user.id, `Converted to booking ${b.invoice_no}`]);
    await logActivity(user.id, 'convert', 'enquiry', String(id), { booking: b.id });
    return json({ id: b.id, invoice_no: b.invoice_no }, 201);
  });
}
