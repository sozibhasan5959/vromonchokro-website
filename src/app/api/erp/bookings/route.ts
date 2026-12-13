import { z } from 'zod';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';
import { addBookingNote, createBooking, resolveBookable } from '@/lib/server/bookings';
import { dateOrNull, staffId } from '@/lib/server/booking-admin';

const schema = z.object({
  item: z.string().max(200).optional(), destination: z.string().trim().max(160).optional(),
  name: z.string().trim().min(2).max(120), phone: z.string().trim().min(6).max(30), email: z.string().trim().max(190).optional(), address: z.string().trim().max(255).optional(),
  check_in: z.string().optional(), check_out: z.string().optional(),
  adults: z.coerce.number().int().min(1).max(500), children: z.coerce.number().int().min(0).max(500).default(0), rooms: z.union([z.literal(''), z.coerce.number().int().min(1).max(200)]).optional(),
  unit_price: z.union([z.literal(''), z.coerce.number().min(0)]).optional(), quantity: z.coerce.number().int().min(1).max(1000).optional(), discount: z.coerce.number().min(0).default(0),
  received_by: z.any().optional(), assigned_to: z.any().optional(), note: z.string().max(3000).optional(), source: z.enum(['phone', 'walk_in', 'whatsapp', 'facebook', 'website', 'other']).default('phone'),
  locale: z.enum(['bn', 'en']).default('en'),
});

/** Staff create a booking taken by phone, WhatsApp or at the office. */
export function POST(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.manageBookings);
    const p = schema.safeParse(await readJson(req));
    if (!p.success) throw new HttpError(422, 'Fill in name, phone, travellers and a package or destination.');
    const d = p.data;
    const item = await resolveBookable(d.item, d.locale);
    if (!item && !d.destination) throw new HttpError(422, 'Choose a package or type a destination.');
    const unit = d.unit_price === '' || d.unit_price === undefined ? item?.price ?? null : d.unit_price;
    const qty = d.quantity || d.adults;
    const b = await createBooking({
      item, destination: d.destination || undefined, name: d.name, phone: d.phone.replace(/[\s-]/g, ''), email: d.email || undefined, address: d.address,
      check_in: dateOrNull(d.check_in, 'Check-in') || undefined, check_out: dateOrNull(d.check_out, 'Check-out') || undefined,
      adults: d.adults, children: d.children, rooms: typeof d.rooms === 'number' ? d.rooms : null, locale: d.locale, source: d.source,
      unit_price: unit, quantity: qty, discount: d.discount, total: unit ? Math.max(0, unit * qty - d.discount) : 0, price_confirmed: unit !== null,
      created_by: user.id, received_by: (await staffId(d.received_by)) ?? user.id,
    });
    const assigned = await staffId(d.assigned_to);
    if (assigned) {
      const { execute } = await import('@/lib/db');
      await execute('UPDATE bookings SET assigned_to = ? WHERE id = ?', [assigned, b.id]);
    }
    await addBookingNote(b.id, user.id, `Booking created by staff (${d.source}).${d.note ? `\n${d.note}` : ''}`);
    await logActivity(user.id, 'create', 'booking', String(b.id), { invoice: b.invoice_no });
    return json({ id: b.id, invoice_no: b.invoice_no }, 201);
  });
}
