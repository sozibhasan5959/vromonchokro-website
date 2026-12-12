import { reorderRows } from '@/lib/server/admin-crud';
import { guardResource, readJson } from '@/lib/server/admin-resource';
import { handle, HttpError, json } from '@/lib/server/api';
import { logActivity } from '@/lib/server/auth';

export function POST(req: Request, { params }: { params: Promise<{ resource: string }> }) {
  return handle(async () => {
    const { r, user } = await guardResource(req, (await params).resource);
    const { ids } = await readJson(req);
    if (!Array.isArray(ids)) throw new HttpError(400, 'ids must be an array');
    await reorderRows(r, ids);
    await logActivity(user.id, 'reorder', r.key);
    return json({ ok: true });
  });
}
