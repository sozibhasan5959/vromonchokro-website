import crypto from 'node:crypto';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { execute } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { ROLES, can, hashPassword, logActivity, passwordProblems, pinProblems, pinTaken } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';

const schema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().max(190).optional().default(''),
  phone: z.string().trim().max(30).optional().default(''),
  job_title: z.string().trim().max(80).optional().default(''),
  role: z.enum(ROLES),
  password: z.string().max(200).optional().default(''),
  pin: z.string().max(64).optional().default(''),
});

/**
 * Add a user. Staff who only use the ERP PIN need no email or password: a placeholder address and an
 * unusable random password are stored, so they can sign in with their PIN only.
 */
export function POST(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.manageUsers);
    const p = schema.safeParse(await readJson(req));
    if (!p.success) throw new HttpError(422, 'Fill in a name and choose a role.');
    const d = p.data;
    if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) throw new HttpError(422, 'Enter a valid email or leave it empty.', { email: 'Invalid email' });
    if (!d.pin && !(d.email && d.password)) throw new HttpError(422, 'Give the staff member a PIN, or an email and password (or both).');
    if (d.password) { const problem = passwordProblems(d.password); if (problem) throw new HttpError(422, problem, { password: problem }); }
    if (d.password && !d.email) throw new HttpError(422, 'A password needs an email to sign in with.', { email: 'Required with a password' });
    if (d.pin) {
      const problem = pinProblems(d.pin);
      if (problem) throw new HttpError(422, problem, { pin: problem });
      if (await pinTaken(d.pin, 0)) throw new HttpError(422, 'Another account already uses this PIN. Choose a different one.', { pin: 'Already used' });
    }
    const email = d.email || `pin-${crypto.randomBytes(6).toString('hex')}@staff.invalid`;
    const pwHash = d.password ? await hashPassword(d.password) : await hashPassword(crypto.randomBytes(24).toString('hex'));
    try {
      const res = await execute('INSERT INTO users (name, email, phone, job_title, password_hash, pin_hash, role, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, 1)',
        [d.name, email, d.phone || null, d.job_title || null, pwHash, d.pin ? await bcrypt.hash(d.pin, 12) : null, d.role]);
      await logActivity(user.id, 'create', 'user', String(res.insertId), { email: d.email || '(PIN only)', role: d.role, pin: !!d.pin });
      return json({ id: res.insertId }, 201);
    } catch (e: any) {
      if (e?.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'A user with this email already exists.');
      throw e;
    }
  });
}
