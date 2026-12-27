import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { execute, queryOne } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, hashPassword, logActivity, pinProblems, pinTaken, SESSION_COOKIE } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';
import { closeResets, tellOwners } from '@/lib/server/reset-requests';

/** Set, change or remove the signed-in user's ERP PIN. Requires the current password or current PIN,
 *  except with `reset: true`: the super admin, already signed in, forgot it. Nobody else can reach this. */
export function POST(req: Request) {
  return handle(async () => {
    const me = await adminGuard(req, can.manageUsers);
    const { current, pin, remove, reset } = await readJson(req);
    const row = await queryOne<{ password_hash: string; pin_hash: string | null }>('SELECT password_hash, pin_hash FROM users WHERE id = ?', [me.id]);
    const cur = String(current || '');
    // The current password or the current PIN proves it is the owner (PIN-only accounts have no known password).
    const ok = !!row && ((reset === true && remove !== true) || (await bcrypt.compare(cur, row.password_hash)) || (!!row.pin_hash && (await bcrypt.compare(cur, row.pin_hash))));
    if (!ok) throw new HttpError(422, 'Current password or PIN is incorrect.', { current: 'Incorrect' });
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
    if (reset === true) {
      // A forgotten PIN may be in someone else's hands: sign out every other device.
      const token = (await cookies()).get(SESSION_COOKIE)?.value || '';
      await execute('DELETE FROM sessions WHERE user_id = ? AND id <> ?', [me.id, crypto.createHash('sha256').update(token).digest('hex')]);
      await tellOwners(me, 'PIN');
    }
    await closeResets(me.id, me.id);
    await logActivity(me.id, reset === true ? 'pin_reset' : 'pin_set', 'user', String(me.id));
    return json({ ok: true });
  });
}
