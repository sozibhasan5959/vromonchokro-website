import { execute, query, queryOne } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import bcrypt from 'bcryptjs';
import { ROLES, can, hashPassword, logActivity, passwordProblems, pinProblems, pinTaken } from '@/lib/server/auth';
import { parseId, readJson } from '@/lib/server/admin-resource';
import { closeResets } from '@/lib/server/reset-requests';
import { cleanText } from '@/lib/server/sanitize';
import { parseSections, SECTION_KEYS } from '@/lib/sections';

/** null = usual for the role; otherwise only known section keys. */
const list = (v: unknown) => {
  if (v === null) return null;
  if (!Array.isArray(v) || v.some((k) => !SECTION_KEYS.includes(k))) throw new HttpError(422, 'Unknown section');
  return JSON.stringify(parseSections(v));
};


async function activeOwners() {
  const [{ n }] = await query<{ n: number }>("SELECT COUNT(*) AS n FROM users WHERE role = 'super_admin' AND is_active = 1");
  return Number(n);
}

export function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const me = await adminGuard(req, can.manageUsers);
    const id = parseId((await params).id);
    const target = await queryOne<{ role: string; is_active: number }>('SELECT role, is_active FROM users WHERE id = ?', [id]);
    if (!target) throw new HttpError(404, 'Not found');
    const b = await readJson(req);
    const sets: string[] = []; const vals: (string | number | null)[] = [];
    let endSessions = false;

    if (b.name !== undefined) { const n = cleanText(b.name, 120); if (n.length < 2) throw new HttpError(422, 'Name is too short'); sets.push('name = ?'); vals.push(n); }
    if (b.role !== undefined) {
      if (!ROLES.includes(b.role)) throw new HttpError(422, 'Invalid role');
      if (id === me.id && b.role !== 'super_admin') throw new HttpError(422, 'You cannot remove your own owner role.');
      sets.push('role = ?'); vals.push(b.role); endSessions = true;
    }
    if (b.is_active !== undefined) {
      if (id === me.id && !b.is_active) throw new HttpError(422, 'You cannot deactivate yourself.');
      sets.push('is_active = ?'); vals.push(b.is_active ? 1 : 0); if (!b.is_active) endSessions = true;
    }
    if (b.password !== undefined) {
      const problem = passwordProblems(String(b.password));
      if (problem) throw new HttpError(422, problem);
      sets.push('password_hash = ?', 'failed_logins = 0', 'locked_until = NULL'); vals.push(await hashPassword(String(b.password))); endSessions = true;
    }
    if (b.phone !== undefined) { sets.push('phone = ?'); vals.push(cleanText(b.phone, 30)); }
    if (b.job_title !== undefined) { sets.push('job_title = ?'); vals.push(cleanText(b.job_title, 80)); }
    if (b.pin !== undefined) {
      if (b.pin === null || b.pin === '') { sets.push('pin_hash = NULL'); }
      else {
        const pin = String(b.pin);
        const problem = pinProblems(pin);
        if (problem) throw new HttpError(422, problem);
        if (await pinTaken(pin, id)) throw new HttpError(422, 'Another account already uses this PIN.');
        sets.push('pin_hash = ?'); vals.push(await bcrypt.hash(pin, 12));
      }
      endSessions = true;
    }
    // Sections: what this person may open, and what they may open for others. Works from their next click.
    if (b.sections !== undefined) { sets.push('sections = ?'); vals.push(list(b.sections)); }
    if (b.grants !== undefined) { sets.push('`grants` = ?'); vals.push(b.grants === null || (Array.isArray(b.grants) && !b.grants.length) ? null : list(b.grants)); }
    if ((b.sections !== undefined || b.grants !== undefined) && target.role === 'super_admin') throw new HttpError(422, 'A super admin always has every section.');
    if (b.unlock) sets.push('failed_logins = 0', 'locked_until = NULL');
    if (!sets.length) throw new HttpError(400, 'Nothing to update');

    // Never leave the site without an active owner.
    if (target.role === 'super_admin' && target.is_active && ((b.role && b.role !== 'super_admin') || b.is_active === false) && (await activeOwners()) <= 1) {
      throw new HttpError(422, 'At least one active super admin must remain.');
    }
    await execute(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, [...vals, id]);
    if (b.pin || b.password) await closeResets(id, me.id);
    if (endSessions && id !== me.id) await execute('DELETE FROM sessions WHERE user_id = ?', [id]);
    await logActivity(me.id, 'update', 'user', String(id), { ...b, password: b.password ? '(changed)' : undefined, pin: b.pin !== undefined ? '(changed)' : undefined });
    return json({ ok: true });
  });
}
