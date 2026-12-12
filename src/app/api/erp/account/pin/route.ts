import bcrypt from 'bcryptjs';
import { execute, queryOne } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { hashPassword, logActivity, pinProblems, pinTaken } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';

/** Set, change or remove the signed-in user's ERP PIN. Always requires the current password. */
export function POST(req: Request) {
  return handle(async () => {
    const me = await adminGuard(req);
    const { current, pin, remove } = await readJson(req);
    const row = await queryOne<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = ?', [me.id]);
    if (!row || !(await bcrypt.compare(String(current || ''), row.password_hash))) throw new HttpError(422, 'Current password is incorrect.', { current: 'Incorrect' });
    if (remove === true) {
      await execute('UPDATE users SET pin_hash = NULL WHERE id = ?', [me.id]);
      await logActivity(me.id, 'pin_remove', 'user', String(me.id));
      return json({ ok: true });
    }
    const value = String(pin || '');
    const problem = pinProblems(value);
    if (problem) throw new HttpError(422, problem, { pin: problem });
    if (await pinTaken(value, me.id)) throw new HttpError(422, 'Choose a different PIN.', { pin: 'Choose a different PIN.' });
    await execute('UPDATE users SET pin_hash = ? WHERE id = ?', [await hashPassword(value), me.id]);
    await logActivity(me.id, 'pin_set', 'user', String(me.id));
    return json({ ok: true });
  });
}
