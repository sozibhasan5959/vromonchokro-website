import { execute } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { parseId, readJson } from '@/lib/server/admin-resource';

type Ctx = { params: Promise<{ id: string }> };

export function PATCH(req: Request, { params }: Ctx) {
  return handle(async () => {
    await adminGuard(req, can.manageEnquiries);
    const id = parseId((await params).id);
    const { is_read } = await readJson(req);
    const res = await execute('UPDATE contact_messages SET is_read = ? WHERE id = ?', [is_read ? 1 : 0, id]);
    if (!res.affectedRows) throw new HttpError(404, 'Not found');
    return json({ ok: true });
  });
}

export function DELETE(req: Request, { params }: Ctx) {
  return handle(async () => {
    const user = await adminGuard(req, can.manageSettings);
    const id = parseId((await params).id);
    const res = await execute('DELETE FROM contact_messages WHERE id = ?', [id]);
    if (!res.affectedRows) throw new HttpError(404, 'Not found');
    await logActivity(user.id, 'delete', 'contact_message', String(id));
    return json({ ok: true });
  });
}
