import { fieldErrors, looksLikeBot, stayBookingSchema } from '@/lib/validation';
import { handle, HttpError, json } from '@/lib/server/api';
import { publicFormGuard } from '@/lib/server/public-forms';
import { holdStay } from '@/lib/server/availability';
import { userAgent } from '@/lib/server/request';
import { lp } from '@/lib/i18n';
import { execute } from '@/lib/db';
import { getSettings } from '@/lib/repos/content';
import { paySettings, startsAsDraft } from '@/lib/server/booking-pay';

/** Instant booking: holds the room and sends the guest to their booking page to pay online. */
export async function POST(req: Request) {
  return handle(async () => {
    const ip = await publicFormGuard('stay-book', 6);
    const parsed = stayBookingSchema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return json({ error: 'formError', fields: fieldErrors(parsed.error) }, 422);
    const d = parsed.data;
    if (looksLikeBot(d)) return json({ ok: true, url: lp(d.locale, '/') });
    try {
      const b = await holdStay({
        rooms: d.share ? [] : d.rooms?.length ? d.rooms.map((r) => ({ roomId: r.room_id, qty: r.qty })) : [{ roomId: d.room_id!, qty: 1 }], checkIn: d.check_in, checkOut: d.check_out, adults: d.adults, children: d.children,
        infants: d.infants, share: d.share ? { roomId: d.share.room_id, kind: d.share.kind } : null,
        name: d.name, phone: d.phone, email: d.email, note: d.message, locale: d.locale, ip, userAgent: await userAgent(),
      });
      // The room is held while the guest pays; the booking reaches staff as "pending" once a payment comes in.
      if (await startsAsDraft(Number(b.total), paySettings((await getSettings()).booking), true)) {
        await execute('UPDATE bookings SET awaiting_payment = 1 WHERE id = ?', [b.id]);
        return json({ ok: true, invoice_no: b.invoice_no, url: lp(d.locale, `/booking/${b.token}/pay`) });
      }
      return json({ ok: true, invoice_no: b.invoice_no, url: lp(d.locale, `/booking/${b.token}?new=1`) });
    } catch (e) {
      if (e instanceof HttpError && e.message === 'formError') return json({ error: 'formError', fields: e.details }, 422);
      throw e;
    }
  });
}
