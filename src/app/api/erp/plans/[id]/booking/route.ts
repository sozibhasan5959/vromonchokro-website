import { execute } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { parseId } from '@/lib/server/admin-resource';
import { addBookingNote, createBooking } from '@/lib/server/bookings';
import { addRequestNote, getPlan, getRequest } from '@/lib/server/dream';
import { planTotals } from '@/lib/dream';

/** The guest agreed: the plan becomes a normal booking with its price, so payment and invoice work as for every booking. */
export function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await adminGuard(req, (u) => can.customTours(u) && can.manageBookings(u));
    const id = parseId((await params).id);
    const p = await getPlan(id);
    if (!p) throw new HttpError(404, 'Not found');
    if (p.booking_id) return json({ ok: true, id: p.booking_id });
    if (p.name.trim().length < 2 || p.phone.replace(/\D/g, '').length < 6) throw new HttpError(422, "Write the guest's name and phone number first, then save.");
    const { total } = planTotals(p.data);
    if (total <= 0) throw new HttpError(422, 'The plan has no price yet.');
    // Two clicks at once must not make two bookings.
    const claim = await execute("UPDATE tour_plans SET status = 'booked' WHERE id = ? AND booking_id IS NULL AND status <> 'booked'", [id]);
    if (!claim.affectedRows) throw new HttpError(409, 'This plan is already being booked. Reload the page.');
    try {
      const r = p.request_id ? await getRequest(p.request_id) : null;
      const b = await createBooking({
        item: null, item_type: 'custom', item_title: p.title, destination: p.data.stops.map((s) => s.place).join(', ').slice(0, 160) || undefined,
        name: p.name, phone: p.phone.replace(/[\s-]/g, ''), email: r?.email || undefined, check_in: p.data.start || undefined, check_out: p.data.end || p.data.start || undefined,
        adults: p.data.adults, children: p.data.children, locale: p.lang, source: r && ['whatsapp', 'phone', 'facebook', 'website'].includes(r.source) ? r.source : r?.source === 'office' ? 'walk_in' : 'whatsapp',
        unit_price: total, quantity: 1, total, price_confirmed: true, created_by: user.id, received_by: user.id, min_pay_percent: p.data.advance || null,
      });
      const plan = p.data.days.map((d, i) => `${p.lang === 'bn' ? 'দিন' : 'Day'} ${i + 1}: ${[d.title, d.text].filter(Boolean).join('\n')}`).join('\n\n').slice(0, 4000);
      await execute('UPDATE bookings SET trip_plan = ?, assigned_to = ? WHERE id = ?', [plan || null, r?.assigned_to ?? user.id, b.id]);
      await execute('UPDATE tour_plans SET booking_id = ? WHERE id = ?', [b.id, id]);
      await addBookingNote(b.id, user.id, `Made from tour plan ${p.plan_no}`);
      if (p.request_id) {
        await execute("UPDATE tour_requests SET status = 'booked', booking_id = ? WHERE id = ?", [b.id, p.request_id]);
        await addRequestNote(p.request_id, user.id, `Booking ${b.invoice_no} made from plan ${p.plan_no}`);
      }
      await logActivity(user.id, 'create', 'booking', String(b.id), { from: p.plan_no });
      return json({ ok: true, id: b.id }, 201);
    } catch (e) {
      await execute('UPDATE tour_plans SET status = ? WHERE id = ? AND booking_id IS NULL', [p.status, id]);
      throw e;
    }
  });
}
