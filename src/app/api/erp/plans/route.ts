import { adminGuard, handle, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';
import { claim, ownPlan, ownRequest } from '@/lib/server/scope';
import { createPlan } from '@/lib/server/dream';

/** POST { request_id } from a guest's request, { copy_of } from an earlier plan, or {} for an empty one. */
export function POST(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.customTours);
    const b = await readJson(req);
    const request = b.request_id ? await ownRequest(user, Number(b.request_id) || 0) : null;
    const from = b.copy_of ? await ownPlan(user, Number(b.copy_of) || 0) : null;
    if (request) await claim(user, 'request', request as unknown as Record<string, unknown>);
    const id = await createPlan(user.id, { request, from, lang: b.lang === 'en' ? 'en' : 'bn' });
    await logActivity(user.id, 'create', 'tour_plan', String(id));
    return json({ ok: true, id }, 201);
  });
}
