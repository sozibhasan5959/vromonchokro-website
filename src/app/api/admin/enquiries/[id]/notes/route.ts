import { execute, queryOne } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { parseId, readJson } from '@/lib/server/admin-resource';
import { cleanText } from '@/lib/server/sanitize';

export function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await adminGuard(req, can.manageEnquiries);
    const id = parseId((await params).id);
    const note = cleanText((await readJson(req)).note, 4000);
    if (!note) throw new HttpError(422, 'Write a note first');
    if (!(await queryOne('SELECT id FROM enquiries WHERE id = ?', [id]))) throw new HttpError(404, 'Not found');
    await execute('INSERT INTO enquiry_notes (enquiry_id, user_id, note) VALUES (?, ?, ?)', [id, user.id, note]);
    await execute('UPDATE enquiries SET updated_at = NOW() WHERE id = ?', [id]);
    await logActivity(user.id, 'note', 'enquiry', String(id));
    return json({ ok: true }, 201);
  });
}
