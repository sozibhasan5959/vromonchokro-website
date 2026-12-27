import { z } from 'zod';
import { handle, HttpError, json } from '@/lib/server/api';
import { publicFormGuard } from '@/lib/server/public-forms';
import { getBookingByToken } from '@/lib/server/bookings';
import { loadGateway, newGatewayRef, startGatewayPayment } from '@/lib/server/payments';
import { payableOnline, paySettings } from '@/lib/server/booking-pay';
import { publicOrigin } from '@/lib/server/request';
import { getSettings } from '@/lib/repos/content';
import { execute } from '@/lib/db';
import { recheckStay } from '@/lib/server/availability';

const schema = z.object({ token: z.string().regex(/^[a-f0-9]{32}$/), method: z.enum(['eps', 'sslcommerz']), plan: z.enum(['advance', 'full']).optional(), amount: z.coerce.number().positive().max(10_000_000).optional() });

export async function POST(req: Request) {
  return handle(async () => {
    const ip = await publicFormGuard('pay-start', 10);
    const p = schema.safeParse(await req.json().catch(() => ({})));
    if (!p.success) throw new HttpError(422, 'formError');
    const b = await getBookingByToken(p.data.token);
    if (!b) throw new HttpError(404, 'Not found');
    // Room bookings: make sure the partner did not fill the room since the guest booked.
    if (b.room_id) await recheckStay(b);
    const amounts = await payableOnline(b, paySettings((await getSettings()).booking));
    if (!amounts) throw new HttpError(409, 'Online payment is not available for this booking yet');
    // The guest types how much to pay (older pages send a plan). Gateways do not take less than ৳10.
    const asked = p.data.amount ?? (p.data.plan === 'advance' && amounts.advance ? amounts.advance : amounts.full);
    const amount = Math.round(asked * 100) / 100;
    if (!(amount >= amounts.min) || (!amounts.open && amount > amounts.full)) throw new HttpError(422, amounts.minPercent && amount < amounts.min ? 'payAmountMin' : 'payAmountErr');
    const g = await loadGateway(p.data.method);
    if (!g) throw new HttpError(409, 'This payment method is not available');

    const ref = newGatewayRef();
    await execute(
      "INSERT INTO booking_payments (booking_id, amount, method, channel, status, gateway_ref, submitted_by) VALUES (?, ?, ?, 'online', 'initiated', ?, 'gateway')",
      [b.id, amount, g.code, ref]);
    const origin = await publicOrigin();
    const cb = (r: string) => `${origin}/api/public/pay/callback/${g.code}?ref=${ref}&r=${r}`;
    try {
      const url = await startGatewayPayment(g, {
        ref, amount, invoiceNo: b.invoice_no, productName: b.item_title || b.destination || 'Travel booking', ip,
        customer: { name: b.name, phone: b.phone, email: b.email, address: b.address },
        urls: { success: cb('success'), fail: cb('fail'), cancel: cb('cancel'), ipn: `${origin}/api/public/pay/ipn` },
      });
      return json({ ok: true, url });
    } catch (e) {
      await execute("UPDATE booking_payments SET status = 'failed', gateway_data = ? WHERE gateway_ref = ?", [JSON.stringify({ error: (e as Error).message }).slice(0, 2000), ref]);
      console.error('payment start failed', (e as Error).message);
      throw new HttpError(502, 'The payment gateway did not respond. Please try again or call us.');
    }
  });
}
