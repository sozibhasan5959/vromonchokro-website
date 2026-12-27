import { execute, queryOne } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { parseId, readJson } from '@/lib/server/admin-resource';
import { findUsage, removeUploadFile } from '@/lib/server/media';
import { cleanText } from '@/lib/server/sanitize';

type Ctx = { params: Promise<{ id: string }> };

export function PUT(req: Request, { params }: Ctx) {
  return handle(async () => {
    const user = await adminGuard(req, can.use('gallery'));
    const id = parseId((await params).id);
    const b = await readJson(req);
    const res = await execute('UPDATE media SET alt_bn = ?, alt_en = ?, folder = ? WHERE id = ?', [cleanText(b.alt_bn, 255) || null, cleanText(b.alt_en, 255) || null, cleanText(b.folder, 100) || 'general', id]);
    if (!res.affectedRows) throw new HttpError(404, 'Not found');
    await logActivity(user.id, 'update', 'media', String(id));
    return json({ ok: true });
  });
}

export function DELETE(req: Request, { params }: Ctx) {
  return handle(async () => {
    const user = await adminGuard(req, can.use('gallery'));
    const id = parseId((await params).id);
    const row = await queryOne<{ path: string }>('SELECT path FROM media WHERE id = ?', [id]);
    if (!row) throw new HttpError(404, 'Not found');
    const force = new URL(req.url).searchParams.get('force') === '1';
    const used = await findUsage(row.path);
    if (used.length && !force) throw new HttpError(409, `This file is still used in: ${used.join(', ')}. Delete anyway?`, { used: used.join(', ') });
    await execute('DELETE FROM media WHERE id = ?', [id]);
    await removeUploadFile(row.path);
    await logActivity(user.id, 'delete', 'media', String(id), { path: row.path });
    return json({ ok: true });
  });
}
