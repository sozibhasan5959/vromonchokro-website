import { revalidateTag } from 'next/cache';
import { execute, queryOne } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { parseId, readJson } from '@/lib/server/admin-resource';
import { cleanText } from '@/lib/server/sanitize';
import { removeMemoryFiles } from '@/lib/server/memories';

type Ctx = { params: Promise<{ id: string }> };

/** Approve / reject / feature / edit the text of a memory. */
export function PATCH(req: Request, { params }: Ctx) {
  return handle(async () => {
    const user = await adminGuard(req, can.use('memories'));
    const id = parseId((await params).id);
    const b = await readJson(req);
    const sets: string[] = [];
    const vals: (string | number | null)[] = [];
    if (b.status !== undefined) {
      if (!['pending', 'approved', 'rejected'].includes(b.status)) throw new HttpError(422, 'Invalid status');
      sets.push('status = ?', 'reviewed_by = ?', 'reviewed_at = NOW()'); vals.push(b.status, user.id);
    }
    if (b.is_featured !== undefined) { sets.push('is_featured = ?'); vals.push(b.is_featured ? 1 : 0); }
    if (b.sort_order !== undefined) { sets.push('sort_order = ?'); vals.push(Math.max(-9999, Math.min(9999, Math.floor(Number(b.sort_order) || 0)))); }
    for (const [k, max] of [['name', 120], ['location', 120], ['trip', 160], ['story', 2000]] as const) {
      if (b[k] !== undefined) { const v = cleanText(b[k], max); if (k === 'name' && v.length < 2) throw new HttpError(422, 'Name is required'); sets.push(`${k} = ?`); vals.push(v || null); }
    }
    if (!sets.length) throw new HttpError(400, 'Nothing to change');
    const res = await execute(`UPDATE memories SET ${sets.join(', ')} WHERE id = ?`, [...vals, id]);
    if (!res.affectedRows) throw new HttpError(404, 'Not found');
    revalidateTag('content');
    await logActivity(user.id, 'update', 'memory', String(id), { status: b.status, featured: b.is_featured });
    return json({ ok: true });
  });
}

export function DELETE(req: Request, { params }: Ctx) {
  return handle(async () => {
    const user = await adminGuard(req, can.use('memories'));
    const id = parseId((await params).id);
    const row = await queryOne<{ media_json: string | null }>('SELECT media_json FROM memories WHERE id = ?', [id]);
    if (!row) throw new HttpError(404, 'Not found');
    await execute('DELETE FROM memories WHERE id = ?', [id]);
    await removeMemoryFiles(row.media_json);
    revalidateTag('content');
    await logActivity(user.id, 'delete', 'memory', String(id));
    return json({ ok: true });
  });
}
