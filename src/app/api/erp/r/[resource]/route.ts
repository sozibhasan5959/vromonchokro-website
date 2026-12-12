import { createRow, listRows } from '@/lib/server/admin-crud';
import { guardResource, readJson } from '@/lib/server/admin-resource';
import { handle, HttpError, json } from '@/lib/server/api';
import { logActivity } from '@/lib/server/auth';

type Ctx = { params: Promise<{ resource: string }> };

export function GET(req: Request, { params }: Ctx) {
  return handle(async () => {
    const { r } = await guardResource(req, (await params).resource);
    const u = new URL(req.url);
    const filters = Object.fromEntries((r.filters || []).map((f) => [f.col, u.searchParams.get(f.col) || '']));
    return json(await listRows(r, { q: u.searchParams.get('q') || '', page: Number(u.searchParams.get('page')) || 1, filters }));
  });
}

export function POST(req: Request, { params }: Ctx) {
  return handle(async () => {
    const { r, user } = await guardResource(req, (await params).resource);
    if (r.canCreate === false) throw new HttpError(405, 'Items cannot be added here');
    const newId = await createRow(r, await readJson(req), user.id);
    await logActivity(user.id, 'create', r.key, String(newId));
    return json({ id: newId }, 201);
  });
}
