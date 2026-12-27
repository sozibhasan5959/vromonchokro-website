import { execute, queryOne } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, hashPassword, logActivity, passwordProblems, pinProblems, pinTaken } from '@/lib/server/auth';
import { parseId, readJson } from '@/lib/server/admin-resource';
import { closeResets } from '@/lib/server/reset-requests';

/** Super admin answers a request: { pin } and / or { password } sets the new one, { decline: true } closes it. */
export function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const me = await adminGuard(req, can.manageUsers);
    const id = parseId((await params).id);
    const r = await queryOne<{ user_id: number; email: string }>(
      "SELECT r.user_id, u.email FROM reset_requests r JOIN users u ON u.id = r.user_id AND u.is_active = 1 WHERE r.id = ? AND r.status = 'pending'", [id]);
    if (!r) throw new HttpError(404, 'This request was already answered.');
    const b = await readJson(req);
    if (b.decline === true) {
      await closeResets(r.user_id, me.id, 'declined');
      await logActivity(me.id, 'reset_decline', 'user', String(r.user_id));
      return json({ ok: true });
    }
    const pin = String(b.pin || ''), password = String(b.password || '');
    if (!pin && !password) throw new HttpError(422, 'Write the new PIN or password.');
    const sets = ['failed_logins = 0', 'locked_until = NULL'], vals: string[] = [];
    if (pin) {
      const p = pinProblems(pin);
      if (p) throw new HttpError(422, p, { pin: p });
      if (await pinTaken(pin, r.user_id)) throw new HttpError(422, 'Another account already uses this PIN.', { pin: 'Choose a different PIN.' });
      sets.push('pin_hash = ?'); vals.push(await hashPassword(pin));
    }
    if (password) {
      if (r.email.endsWith('@staff.invalid')) throw new HttpError(422, 'This person signs in with a PIN only. Set a PIN.', { password: 'Set a PIN instead.' });
      const p = passwordProblems(password);
      if (p) throw new HttpError(422, p, { password: p });
      sets.push('password_hash = ?'); vals.push(await hashPassword(password));
    }
    await execute(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, [...vals, r.user_id]);
    if (r.user_id !== me.id) await execute('DELETE FROM sessions WHERE user_id = ?', [r.user_id]);
    await closeResets(r.user_id, me.id);
    await logActivity(me.id, 'reset_accept', 'user', String(r.user_id), { pin: !!pin, password: !!password });
    return json({ ok: true });
  });
}
