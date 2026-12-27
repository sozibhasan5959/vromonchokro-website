import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';
import { createPlan, getPlan, getRequest } from '@/lib/server/dream';

/** POST { request_id } from a guest's request, { copy_of } from an earlier plan, or {} for an empty one. */
export function POST(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.customTours);
    const b = await readJson(req);
    const request = b.request_id ? await getRequest(Number(b.request_id) || 0) : null;
    const from = b.copy_of ? await getPlan(Number(b.copy_of) || 0) : null;
    if ((b.request_id && !request) || (b.copy_of && !from)) throw new HttpError(404, 'Not found');
    const id = await createPlan(user.id, { request, from, lang: b.lang === 'en' ? 'en' : 'bn' });
    await logActivity(user.id, 'create', 'tour_plan', String(id));
    return json({ ok: true, id }, 201);
  });
}
