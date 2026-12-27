import { execute } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { parseId, readJson } from '@/lib/server/admin-resource';

type Ctx = { params: Promise<{ id: string }> };

export function PATCH(req: Request, { params }: Ctx) {
  return handle(async () => {
    const user = await adminGuard(req, can.use('subscribers'));
    const id = parseId((await params).id);
    const { status } = await readJson(req);
    if (!['active', 'unsubscribed'].includes(status)) throw new HttpError(422, 'Invalid status');
    const res = await execute('UPDATE newsletter_subscribers SET status = ? WHERE id = ?', [status, id]);
    if (!res.affectedRows) throw new HttpError(404, 'Not found');
    await logActivity(user.id, 'update', 'subscriber', String(id), { status });
    return json({ ok: true });
  });
}

export function DELETE(req: Request, { params }: Ctx) {
  return handle(async () => {
    const user = await adminGuard(req, can.manageSettings);
    const id = parseId((await params).id);
    const res = await execute('DELETE FROM newsletter_subscribers WHERE id = ?', [id]);
    if (!res.affectedRows) throw new HttpError(404, 'Not found');
    await logActivity(user.id, 'delete', 'subscriber', String(id));
    return json({ ok: true });
  });
}
