import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';
import { createRequest } from '@/lib/server/dream';
import { dreamStaffSchema, fieldErrors } from '@/lib/validation';

/** Staff write down a trip someone asked for on WhatsApp, by phone or at the office. */
export function POST(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.customTours);
    const p = dreamStaffSchema.safeParse(await readJson(req));
    if (!p.success) throw new HttpError(422, 'Write the name, and check the marked boxes.', fieldErrors(p.error));
    const { id, reference } = await createRequest(p.data, { source: p.data.source, by: user.id });
    await logActivity(user.id, 'create', 'dream_tour', String(id), { reference });
    return json({ ok: true, id }, 201);
  });
}
