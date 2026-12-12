import 'server-only';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { execute, query, queryOne } from '../db';
import { clientIp, userAgent } from './request';

export type Role = 'super_admin' | 'admin' | 'editor' | 'support';
export type SessionUser = { id: number; name: string; email: string; role: Role; csrf: string };

export const SESSION_COOKIE = 'vc_admin';
const SESSION_DAYS = 7;
const MAX_FAILED = 5;
const LOCK_MINUTES = 15;

// Real hash of a random string, compared against when the email does not exist (constant-time-ish login).
const DUMMY_HASH = bcrypt.hashSync(crypto.randomBytes(16).toString('hex'), 12);
const sha256 = (v: string) => crypto.createHash('sha256').update(v).digest('hex');

export async function hashPassword(pw: string) {
  return bcrypt.hash(pw, 12);
}

export function passwordProblems(pw: string): string | null {
  if (pw.length < 12) return 'Password must be at least 12 characters.';
  if (!/[a-zA-Z]/.test(pw) || !/\d/.test(pw)) return 'Use letters and numbers.';
  return null;
}

/** Role capabilities. Keep this the single source of truth for authorization. */
export const can = {
  manageContent: (r: Role) => r !== 'support',
  manageEnquiries: (r: Role) => ['super_admin', 'admin', 'editor', 'support'].includes(r),
  manageSettings: (r: Role) => r === 'super_admin' || r === 'admin',
  manageUsers: (r: Role) => r === 'super_admin',
  backup: (r: Role) => r === 'super_admin' || r === 'admin',
  viewLogs: (r: Role) => r === 'super_admin' || r === 'admin',
};

export async function login(emailRaw: string, password: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const email = emailRaw.trim().toLowerCase();
  const ip = await clientIp();

  // Throttle by IP regardless of account: 20 attempts per 15 minutes.
  const [{ n }] = await query<{ n: number }>(
    'SELECT COUNT(*) AS n FROM login_attempts WHERE ip = ? AND success = 0 AND created_at > NOW() - INTERVAL 15 MINUTE',
    [ip],
  );
  if (n >= 20) return { ok: false, error: 'Too many attempts from this network. Try again in 15 minutes.' };

  const user = await queryOne<{ id: number; password_hash: string; is_active: number; failed_logins: number; locked: number }>(
    'SELECT id, password_hash, is_active, failed_logins, (locked_until IS NOT NULL AND locked_until > NOW()) AS locked FROM users WHERE email = ?',
    [email],
  );
  // Always run bcrypt so response time does not reveal whether the email exists.
  const valid = await bcrypt.compare(password, user?.password_hash || DUMMY_HASH);
  await execute('INSERT INTO login_attempts (ip, email, success) VALUES (?, ?, ?)', [ip, email.slice(0, 190), valid && !!user ? 1 : 0]);

  if (!user || !user.is_active) return { ok: false, error: 'Email or password is incorrect.' };
  if (user.locked) return { ok: false, error: `Account locked after repeated failures. Try again in ${LOCK_MINUTES} minutes.` };
  if (!valid) {
    const failed = user.failed_logins + 1;
    await execute(
      `UPDATE users SET failed_logins = ?, locked_until = ${failed >= MAX_FAILED ? `NOW() + INTERVAL ${LOCK_MINUTES} MINUTE` : 'locked_until'} WHERE id = ?`,
      [failed >= MAX_FAILED ? 0 : failed, user.id],
    );
    return { ok: false, error: 'Email or password is incorrect.' };
  }

  await execute('UPDATE users SET failed_logins = 0, locked_until = NULL, last_login_at = NOW() WHERE id = ?', [user.id]);
  await createSession(user.id);
  await logActivity(user.id, 'login', 'user', String(user.id));
  return { ok: true };
}

export async function createSession(userId: number) {
  const token = crypto.randomBytes(32).toString('hex');
  const csrf = crypto.randomBytes(32).toString('hex');
  await execute(
    `INSERT INTO sessions (id, user_id, csrf_token, ip, user_agent, expires_at) VALUES (?, ?, ?, ?, ?, NOW() + INTERVAL ${SESSION_DAYS} DAY)`,
    [sha256(token), userId, csrf, await clientIp(), await userAgent()],
  );
  // Opportunistic cleanup of expired rows
  await execute('DELETE FROM sessions WHERE expires_at < NOW()');
  await execute('DELETE FROM login_attempts WHERE created_at < NOW() - INTERVAL 30 DAY');
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: SESSION_DAYS * 86400,
  });
}

export async function logout() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await execute('DELETE FROM sessions WHERE id = ?', [sha256(token)]);
  jar.delete(SESSION_COOKIE);
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const row = await queryOne<{ id: number; name: string; email: string; role: Role; csrf_token: string; is_active: number; sid: string; stale: number }>(
    `SELECT u.id, u.name, u.email, u.role, u.is_active, s.csrf_token, s.id AS sid, (s.last_seen_at < NOW() - INTERVAL 5 MINUTE) AS stale
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.id = ? AND s.expires_at > NOW()`,
    [sha256(token)],
  );
  if (!row || !row.is_active) return null;
  if (row.stale) await execute('UPDATE sessions SET last_seen_at = NOW() WHERE id = ?', [row.sid]);
  return { id: row.id, name: row.name, email: row.email, role: row.role, csrf: row.csrf_token };
}

/** For admin pages: redirect to login when signed out, to the dashboard when the role lacks access. */
export async function requireUser(check?: (r: Role) => boolean): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect('/admin/login');
  if (check && !check(user.role)) redirect('/admin?denied=1');
  return user;
}

export async function logActivity(userId: number | null, action: string, entity?: string, entityId?: string, details?: unknown) {
  try {
    await execute('INSERT INTO activity_logs (user_id, action, entity, entity_id, details, ip) VALUES (?, ?, ?, ?, ?, ?)', [
      userId,
      action.slice(0, 50),
      entity?.slice(0, 50) ?? null,
      entityId?.slice(0, 64) ?? null,
      details === undefined ? null : JSON.stringify(details).slice(0, 4000),
      await clientIp(),
    ]);
  } catch {
    // Logging must never break the action being logged.
  }
}
