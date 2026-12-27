import { dreamSchema, fieldErrors, looksLikeBot } from '@/lib/validation';
import { handle, json } from '@/lib/server/api';
import { createRequest, queueDreamAlert } from '@/lib/server/dream';
import { publicFormGuard } from '@/lib/server/public-forms';

/** A guest's own trip idea. Goes to ERP > Dream tour requests, never to the ordinary enquiries. */
export async function POST(req: Request) {
  return handle(async () => {
    const ip = await publicFormGuard('dream-tour', 5);
    const parsed = dreamSchema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return json({ error: 'formError', fields: fieldErrors(parsed.error) }, 422);
    if (looksLikeBot(parsed.data)) return json({ ok: true, reference: 'DT-000000-0000' });
    const { id, reference } = await createRequest(parsed.data, { source: 'website', ip });
    queueDreamAlert(id);
    return json({ ok: true, reference });
  });
}
