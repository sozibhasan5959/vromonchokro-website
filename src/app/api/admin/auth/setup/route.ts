import { z } from 'zod';
import { handle, HttpError, json } from '@/lib/server/api';
import { createSession, hashPassword, logActivity, passwordProblems } from '@/lib/server/auth';
import { clientIp, sameOrigin } from '@/lib/server/request';
import { rateLimit } from '@/lib/server/rate-limit';
import { readJson } from '@/lib/server/admin-resource';
import { setupState, tokenMatches } from '@/lib/server/setup';
import { transaction } from '@/lib/db';

const schema = z.object({
  token: z.string().min(1).max(300),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email().max(190),
  password: z.string().max(200),
});

export function POST(req: Request) {
  return handle(async () => {
    if (!(await sameOrigin())) throw new HttpError(403, 'Security check failed.');
    if (!rateLimit(`setup:${await clientIp()}`, 10, 15 * 60_000).ok) throw new HttpError(429, 'Too many attempts. Wait 15 minutes.');
    if ((await setupState()) !== 'open') throw new HttpError(403, 'Setup is closed.');
    const p = schema.safeParse(await readJson(req));
    if (!p.success) throw new HttpError(422, 'Fill in every field with valid values.');
    if (!tokenMatches(p.data.token)) throw new HttpError(403, 'Setup token is incorrect.');
    const problem = passwordProblems(p.data.password);
    if (problem) throw new HttpError(422, problem);
    const hash = await hashPassword(p.data.password);
    // Re-check inside a locking transaction so two simultaneous requests cannot both create an owner.
    const userId = await transaction(async (conn) => {
      const [rows] = await conn.query('SELECT COUNT(*) AS n FROM users FOR UPDATE');
      if (Number((rows as { n: number }[])[0].n) > 0) throw new HttpError(403, 'Setup is closed.');
      const [res] = await conn.execute("INSERT INTO users (name, email, password_hash, role, is_active) VALUES (?, ?, ?, 'super_admin', 1)", [p.data.name, p.data.email, hash]);
      return (res as { insertId: number }).insertId;
    });
    await createSession(userId);
    await logActivity(userId, 'setup', 'user', String(userId));
    return json({ ok: true });
  });
}
