import { z } from 'zod';
import { handle, json } from '@/lib/server/api';
import { publicFormGuard } from '@/lib/server/public-forms';
import { queryOne } from '@/lib/db';
import { lp } from '@/lib/i18n';

const schema = z.object({ invoice: z.string().trim().max(30), phone: z.string().trim().max(30), locale: z.enum(['bn', 'en']).default('en') });

/** Invoice number + the phone used at booking -> the customer's booking page. Both must match. */
export async function POST(req: Request) {
  return handle(async () => {
    await publicFormGuard('booking-track', 8);
    const p = schema.safeParse(await req.json().catch(() => ({})));
    if (!p.success) return json({ error: 'formError' }, 422);
    const digits = p.data.phone.replace(/\D/g, '').slice(-10);
    const inv = p.data.invoice.toUpperCase().replace(/\s/g, '');
    if (digits.length < 10 || !/^VC-\d{4}-\d{5}$/.test(inv)) return json({ error: 'notFound' }, 404);
    const b = await queryOne<{ token: string; phone: string }>('SELECT token, phone FROM bookings WHERE invoice_no = ?', [inv]);
    if (!b || b.phone.replace(/\D/g, '').slice(-10) !== digits) return json({ error: 'notFound' }, 404);
    return json({ ok: true, url: lp(p.data.locale, `/booking/${b.token}`) });
  });
}
