import { z } from 'zod';
import { handle, json } from '@/lib/server/api';
import { publicFormGuard } from '@/lib/server/public-forms';
import { readTrackId, track } from '@/lib/server/track';

const schema = z.object({ q: z.string().trim().max(40), second: z.string().trim().max(40).optional(), locale: z.enum(['bn', 'en']).default('en') });

/** Any one of: invoice number, trip plan ID, enquiry number, phone. Both a number and the phone open the whole booking. */
export async function POST(req: Request) {
  return handle(async () => {
    await publicFormGuard('booking-track', 12);
    const p = schema.safeParse(await req.json().catch(() => ({})));
    const id = p.success ? readTrackId(p.data.q) : null;
    if (!p.success || !id) return json({ error: 'badId' }, 422);
    const second = p.data.second ? readTrackId(p.data.second) : null;
    // The second box asks for the other kind of number; the same kind twice proves nothing.
    if (p.data.second && (!second || (second.kind === 'phone') === (id.kind === 'phone'))) return json({ error: 'badId' }, 422);
    const r = await track(id, second, p.data.locale);
    return r ? json({ ok: true, ...r }) : json({ error: 'notFound' }, 404);
  });
}
