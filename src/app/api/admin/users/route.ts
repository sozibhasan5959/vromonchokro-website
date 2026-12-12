import { z } from 'zod';
import { execute } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, hashPassword, logActivity, passwordProblems } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';

const ROLES = ['super_admin', 'admin', 'editor', 'support'] as const;
const schema = z.object({ name: z.string().trim().min(2).max(120), email: z.string().trim().toLowerCase().email().max(190), role: z.enum(ROLES), password: z.string().max(200) });

export function POST(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.manageUsers);
    const p = schema.safeParse(await readJson(req));
    if (!p.success) throw new HttpError(422, 'Fill in name, a valid email and a role.');
    const problem = passwordProblems(p.data.password);
    if (problem) throw new HttpError(422, problem);
    try {
      const res = await execute('INSERT INTO users (name, email, password_hash, role, is_active) VALUES (?, ?, ?, ?, 1)', [p.data.name, p.data.email, await hashPassword(p.data.password), p.data.role]);
      await logActivity(user.id, 'create', 'user', String(res.insertId), { email: p.data.email, role: p.data.role });
      return json({ id: res.insertId }, 201);
    } catch (e: any) {
      if (e?.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'A user with this email already exists.');
      throw e;
    }
  });
}
