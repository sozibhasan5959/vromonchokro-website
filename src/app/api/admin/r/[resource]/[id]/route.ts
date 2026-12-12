import { deleteRow, getRow, updateRow } from '@/lib/server/admin-crud';
import { guardResource, parseId, readJson } from '@/lib/server/admin-resource';
import { handle, HttpError, json } from '@/lib/server/api';
import { logActivity } from '@/lib/server/auth';

type Ctx = { params: Promise<{ resource: string; id: string }> };

export function GET(req: Request, { params }: Ctx) {
  return handle(async () => {
    const p = await params;
    const { r } = await guardResource(req, p.resource);
    const row = await getRow(r, parseId(p.id));
    if (!row) throw new HttpError(404, 'Not found');
    return json(row);
  });
}

export function PUT(req: Request, { params }: Ctx) {
  return handle(async () => {
    const p = await params;
    const { r, user } = await guardResource(req, p.resource);
    const rowId = parseId(p.id);
    const body = await readJson(req);
    await updateRow(r, rowId, body, user.id);
    await logActivity(user.id, 'update', r.key, String(rowId), { fields: Object.keys(body).slice(0, 40) });
    return json({ ok: true });
  });
}

export function DELETE(req: Request, { params }: Ctx) {
  return handle(async () => {
    const p = await params;
    const { r, user } = await guardResource(req, p.resource);
    const rowId = parseId(p.id);
    const old = await deleteRow(r, rowId);
    await logActivity(user.id, 'delete', r.key, String(rowId), { title: old.title_bn || old.name_bn || old.label_bn || old.from_path || old.slug });
    return json({ ok: true });
  });
}
