import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';
import crypto from 'node:crypto';
import { execute, queryOne } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, hashPassword, logActivity, passwordProblems, SESSION_COOKIE } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';

export function POST(req: Request) {
  return handle(async () => {
    const me = await adminGuard(req, can.manageUsers);
    const { current, next } = await readJson(req);
    const row = await queryOne<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = ?', [me.id]);
    if (!row || !(await bcrypt.compare(String(current || ''), row.password_hash))) throw new HttpError(422, 'Current password is incorrect.', { current: 'Incorrect' });
    const problem = passwordProblems(String(next || ''));
    if (problem) throw new HttpError(422, problem, { next: problem });
    await execute('UPDATE users SET password_hash = ? WHERE id = ?', [await hashPassword(String(next)), me.id]);
    // Sign out every other device; keep this session.
    const token = (await cookies()).get(SESSION_COOKIE)?.value || '';
    await execute('DELETE FROM sessions WHERE user_id = ? AND id <> ?', [me.id, crypto.createHash('sha256').update(token).digest('hex')]);
    await logActivity(me.id, 'password_change', 'user', String(me.id));
    return json({ ok: true });
  });
}
