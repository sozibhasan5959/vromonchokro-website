import { z } from 'zod';
import { execute, queryOne } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';
import { addBookingNote, cleanExtras, createBooking, recalcBooking, resolveBookable } from '@/lib/server/bookings';
import { PAY_METHODS, dateOrNull, staffId } from '@/lib/server/booking-admin';
import { cleanText } from '@/lib/server/sanitize';

const num = (min: number, max: number) => z.union([z.literal(''), z.coerce.number().min(min).max(max)]).optional();
const schema = z.object({
  item: z.string().max(200).optional(),
  /** Any service typed by staff when it is not one of the saved packages, resorts, houseboats or visas. */
  item_type: z.enum(['tour', 'event', 'visa', 'resort', 'houseboat', 'ticket', 'custom']).optional(), item_title: z.string().trim().max(200).optional(),
  destination: z.string().trim().max(160).optional(),
  name: z.string().trim().min(2).max(120), phone: z.string().trim().min(6).max(30), email: z.string().trim().max(190).optional(), address: z.string().trim().max(255).optional(),
  check_in: z.string().optional(), check_out: z.string().optional(),
  adults: z.coerce.number().int().min(1).max(500), children: z.coerce.number().int().min(0).max(500).default(0), rooms: z.union([z.literal(''), z.coerce.number().int().min(1).max(500)]).optional(),
  unit_price: num(0, 100_000_000), quantity: z.union([z.literal(''), z.coerce.number().int().min(1).max(1000)]).optional(), discount: z.coerce.number().min(0).default(0),
  received_by: z.any().optional(), assigned_to: z.any().optional(), note: z.string().max(3000).optional(), source: z.enum(['phone', 'walk_in', 'whatsapp', 'facebook', 'website', 'other']).default('phone'),
  locale: z.enum(['bn', 'en']).default('en'),
  room_lines: z.array(z.object({ room_id: z.coerce.number().int().positive(), qty: z.coerce.number().int().min(1).max(500), price: num(0, 100_000_000) })).max(100).optional(),
  extras: z.array(z.record(z.string(), z.unknown())).max(60).optional(),
  confirm: z.boolean().optional(),
  advance: z.object({ amount: num(0, 100_000_000), method: z.string().max(20).optional(), trx_id: z.string().max(80).optional(), sender: z.string().max(60).optional() }).optional(),
});

/**
 * Staff create a booking taken by phone, WhatsApp or at the office: package or rooms, extra services and food,
 * an advance payment (cash or with a transaction ID) and who took it.
 */
export function POST(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.manageBookings);
    const p = schema.safeParse(await readJson(req));
    if (!p.success) throw new HttpError(422, 'Fill in name, phone, travellers and a package or destination.');
    const d = p.data;
    const item = await resolveBookable(d.item, d.locale);
    if (!item && !d.item_title && !d.destination) throw new HttpError(422, 'Choose a package or type what is booked.');
    const extras = cleanExtras(d.extras || []);
    const extrasSum = extras.reduce((s, e) => s + e.amount, 0);
    const ci = dateOrNull(d.check_in, 'Check-in') || undefined;
    const co = dateOrNull(d.check_out, 'Check-out') || undefined;
    const roomLines = item && (item.type === 'resort' || item.type === 'houseboat') ? (d.room_lines || []) : [];
    if (roomLines.length && (!ci || !co || co < ci)) throw new HttpError(422, 'Pick check-in and check-out dates for the rooms.');

    // Advance: checked before anything is saved.
    const adv = d.advance && typeof d.advance.amount === 'number' && d.advance.amount > 0 ? d.advance : null;
    if (adv) {
      if (!(PAY_METHODS as readonly string[]).includes(adv.method || '')) throw new HttpError(422, 'Choose how the advance was paid.');
    }

    const unit = d.unit_price === '' || d.unit_price === undefined ? item?.price ?? null : d.unit_price;
    const qty = typeof d.quantity === 'number' ? d.quantity : d.adults;
    const b = await createBooking({
      item, item_type: d.item_type, item_title: d.item_title, destination: d.destination || undefined, name: d.name, phone: d.phone.replace(/[\s-]/g, ''), email: d.email || undefined, address: d.address,
      check_in: ci, check_out: co, adults: d.adults, children: d.children, rooms: typeof d.rooms === 'number' ? d.rooms : null, locale: d.locale, source: d.source,
      unit_price: roomLines.length ? null : unit, quantity: qty, discount: d.discount,
      total: roomLines.length ? 0 : Math.max(0, (unit || 0) * qty + extrasSum - d.discount), price_confirmed: roomLines.length > 0 || unit !== null || extras.length > 0,
      created_by: user.id, received_by: (await staffId(d.received_by)) ?? user.id,
    });
    try {
      if (roomLines.length) {
        const prop = await queryOne<{ id: number }>('SELECT id FROM properties WHERE id = ?', [item!.id]);
        const r = await reserveRooms(b.id, prop!.id, roomLines, ci!, co!);
        await execute('UPDATE bookings SET unit_price = ?, quantity = ?, total = ? WHERE id = ?', [r.perNight, r.nights, Math.max(0, r.perNight * r.nights + extrasSum - d.discount), b.id]);
      }
    } catch (e) {
      await execute('DELETE FROM bookings WHERE id = ?', [b.id]).catch(() => {});
      throw e;
    }
    if (extras.length) await execute('UPDATE bookings SET extras_json = ? WHERE id = ?', [JSON.stringify(extras), b.id]);
    const picked = await staffId(d.assigned_to);
    const assigned = picked && picked !== user.id && !can.assign(user) ? user.id : picked;
    if (assigned) await execute('UPDATE bookings SET assigned_to = ? WHERE id = ?', [assigned, b.id]);
    if (d.confirm) await execute("UPDATE bookings SET status = 'confirmed', confirmed_by = ?, confirmed_at = NOW() WHERE id = ?", [user.id, b.id]);
    await addBookingNote(b.id, user.id, `Booking entered by staff (${d.source.replace('_', '-')}).${d.note ? `\n${d.note}` : ''}`);

    let paymentId: number | null = null;
    if (adv) {
      const verify = can.verifyPayments(user);
      const ins = await execute(
        `INSERT INTO booking_payments (booking_id, amount, method, channel, status, trx_id, sender, note, submitted_by, recorded_by, received_by, confirmed_by, confirmed_at)
         VALUES (?, ?, ?, 'manual', ?, ?, ?, 'Advance at booking', 'staff', ?, ?, ?, ${verify ? 'NOW()' : 'NULL'})`,
        [b.id, Number(adv.amount), adv.method || 'cash', verify ? 'verified' : 'pending', adv.trx_id ? cleanText(adv.trx_id, 80) : null, adv.sender ? cleanText(adv.sender, 60) : null, user.id, (await staffId(d.received_by)) ?? user.id, verify ? user.id : null]);
      paymentId = ins.insertId;
      await addBookingNote(b.id, user.id, `Advance ${Number(adv.amount).toFixed(2)} via ${adv.method}${adv.trx_id ? ` (${adv.trx_id})` : ''} · ${verify ? 'verified' : 'waiting for accounts to verify'}`);
    }
    await recalcBooking(b.id);
    if (d.confirm && roomLines.length) {
      const { settleStay } = await import('@/lib/server/availability');
      await settleStay(b.id, 'confirmed').catch(() => {});
    }
    await logActivity(user.id, 'create', 'booking', String(b.id), { invoice: b.invoice_no });
    return json({ id: b.id, invoice_no: b.invoice_no, payment_id: paymentId }, 201);
  });
}

async function reserveRooms(bookingId: number, propertyId: number, lines: { room_id: number; qty: number; price?: number | '' }[], ci: string, co: string) {
  const { reserveRoomsForBooking } = await import('@/lib/server/availability');
  return reserveRoomsForBooking(bookingId, propertyId, lines.map((l) => ({ roomId: l.room_id, qty: l.qty, price: typeof l.price === 'number' ? l.price : null })), ci, co);
}
