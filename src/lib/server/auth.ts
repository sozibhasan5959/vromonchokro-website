import 'server-only';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { execute, query, queryOne } from '../db';
import { clientIp, userAgent } from './request';
import { envOwnerPin, matchesEnvOwnerPin, ownerForEnvPin } from './owner-pin';
import { ensureMigrated } from './auto-migrate';
import { parseSections, roleSections, SECTIONS, sectionsFor } from '../sections';

export const ROLES = ['super_admin', 'admin', 'editor', 'support', 'reservations', 'accounts'] as const;
export type Role = (typeof ROLES)[number];
export type SessionUser = {
  id: number; name: string; email: string; role: Role; csrf: string;
  /** Hand-picked sections, null = the usual ones for the role. */
  sections: string[] | null;
  /** Sections the super admin lets this person open for others. */
  grants: string[];
};

export const SESSION_COOKIE = 'vc_erp';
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

/** Who is asking: the role, plus the sections picked by hand for this person (null = the usual ones for the role). */
export type Who = { id?: number; role: Role; sections?: string[] | null };
/** The sections this person can work in. The super admin has all of them, always. */
export const sectionsOf = (u: Who): string[] => (u.role === 'super_admin' || !u.sections ? roleSections(u.role) : u.sections);
const has = (u: Who, ...keys: string[]) => u.role === 'super_admin' || sectionsOf(u).some((k) => keys.includes(k));
const CONTENT_SECTIONS = SECTIONS.filter((s) => s.group === 'Website content').map((s) => s.key);

/** What a person may do. Keep this the single source of truth for authorization (sections live in lib/sections.ts). */
export const can = {
  /** True when the person has any of these sections. */
  use: (...keys: string[]) => (u: Who) => has(u, ...keys),
  /** Pick and upload photos: everyone who edits something with a photo. */
  useMedia: (u: Who) => has(u, ...CONTENT_SECTIONS, 'custom_tours', 'rooms', 'settings', 'customize', 'seo'),
  manageEnquiries: (u: Who) => has(u, 'enquiries'),
  /** View and work on bookings. */
  manageBookings: (u: Who) => has(u, 'bookings', 'bookings_edit'),
  /** Change prices, confirm or cancel bookings. */
  editBookings: (u: Who) => has(u, 'bookings_edit'),
  customTours: (u: Who) => has(u, 'custom_tours'),
  viewPayments: (u: Who) => has(u, 'payments_view', 'payments'),
  /** Verify, reject or refund payments. */
  verifyPayments: (u: Who) => has(u, 'payments'),
  viewAvailability: (u: Who) => has(u, 'availability'),
  editRooms: (u: Who) => has(u, 'rooms'),
  /** Block dates by hand: needs both the rooms and the availability section. */
  blockRooms: (u: Who) => has(u, 'rooms') && has(u, 'availability'),
  /** Payment gateway credentials and manual payment accounts. */
  managePaymentSettings: (u: Who) => has(u, 'payment_settings'),
  manageSettings: (u: Who) => has(u, 'settings'),
  viewLogs: (u: Who) => has(u, 'logs'),
  /** Manager view: everyone's tasks, attendance, reports and location. */
  headTeam: (u: Who) => has(u, 'team_head'),
  /** Give tasks, bookings, enquiries and dream tours to other people. The super admin decides who may. */
  assign: (u: Who) => has(u, 'assign'),
  /** Everyone's bookings, enquiries and dream tours, not only their own. Verifying payments and giving out work need it too. */
  seeAll: (u: Who) => has(u, 'see_all', 'team_head', 'payments', 'assign'),
  /** Every signed-in staff member: own tasks, own status. */
  team: (_u: Who) => true,
  // Never given away: staff accounts, PINs, passwords, sections, the full database file and deleting a booking.
  manageUsers: (u: Who) => u.role === 'super_admin',
  deleteBookings: (u: Who) => u.role === 'super_admin',
  backup: (u: Who) => u.role === 'super_admin',
};

/** Whether this person may open this ERP address at all. Addresses nobody listed are closed for hand-picked staff. */
export function mayOpen(u: Who & { id: number }, path: string): boolean {
  if (u.role === 'super_admin') return true;
  const s = sectionsFor(path);
  if (s === 'base' || s === 'self') return true;
  if (path === `/erp/team/${u.id}`) return true; // own profile and photo
  if (s === null) return !u.sections;
  return has(u, ...s);
}

/** Ids of the active staff who pass a check (for alerts and automatic assignment). */
export async function staffWho(check: (u: Who) => boolean): Promise<{ id: number; role: Role }[]> {
  const rows = await query<{ id: number; role: Role; sections: string | null }>('SELECT id, role, sections FROM users WHERE is_active = 1 ORDER BY id');
  return rows.filter((u) => check({ id: u.id, role: u.role, sections: parseSections(u.sections) }));
}

const recheckFails = new Map<number, number[]>();
/**
 * Re-enter your own password before a dangerous action (for example deleting a booking).
 * Five wrong tries in 15 minutes blocks it for that account.
 */
export async function confirmPassword(userId: number, password: string): Promise<'ok' | 'wrong' | 'blocked'> {
  const now = Date.now();
  const recent = (recheckFails.get(userId) || []).filter((t) => now - t < 15 * 60_000);
  if (recent.length >= MAX_FAILED) return 'blocked';
  const row = await queryOne<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = ? AND is_active = 1', [userId]);
  const valid = await bcrypt.compare(String(password || ''), row?.password_hash || DUMMY_HASH);
  if (valid) { recheckFails.delete(userId); return 'ok'; }
  recheckFails.set(userId, [...recent, now]);
  return 'wrong';
}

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

/**
 * ERP PIN rules. The PIN (digits, or a passphrase with letters and symbols) is matched against every
 * account that has one (there is no username), so it must be long enough that the throttle below makes
 * guessing impractical.
 */
export { pinProblems } from './pin-rules';

const PIN_MARK = '#pin';
const PIN_IP_LIMIT = 5; // failed PINs per network per 15 minutes
const PIN_GLOBAL_LIMIT = 30; // failed PINs across all networks per 15 minutes, then PIN sign-in pauses

export async function loginWithPin(pin: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const ip = await clientIp();
  const [{ mine, all }] = await query<{ mine: number; all: number }>(
    `SELECT COALESCE(SUM(ip = ?), 0) AS mine, COUNT(*) AS \`all\` FROM login_attempts
      WHERE email = ? AND success = 0 AND created_at > NOW() - INTERVAL 15 MINUTE`,
    [ip, PIN_MARK],
  );
  if (Number(mine) >= PIN_IP_LIMIT) return { ok: false, error: `Too many wrong PINs. Try again in ${LOCK_MINUTES} minutes.` };
  if (Number(all) >= PIN_GLOBAL_LIMIT) return { ok: false, error: `PIN sign-in is paused for ${LOCK_MINUTES} minutes after repeated failures. Use email and password.` };

  const users = await query<{ id: number; pin_hash: string }>('SELECT id, pin_hash FROM users WHERE pin_hash IS NOT NULL AND is_active = 1');
  // Compare against every hash (and at least one) so timing does not reveal how many PINs exist or which matched.
  let match: number | null = null;
  for (const u of users.length ? users : [{ id: 0, pin_hash: DUMMY_HASH }]) {
    if ((await bcrypt.compare(pin, u.pin_hash)) && u.id) match = match ?? u.id;
  }
  // The owner PIN from the ERP_OWNER_PIN environment variable.
  if (!match && matchesEnvOwnerPin(pin)) match = await ownerForEnvPin();
  await execute('INSERT INTO login_attempts (ip, email, success) VALUES (?, ?, ?)', [ip, PIN_MARK, match ? 1 : 0]);
  if (!match) return { ok: false, error: 'PIN is incorrect.' };
  await execute('UPDATE users SET last_login_at = NOW() WHERE id = ?', [match]);
  await createSession(match);
  await logActivity(match, 'login_pin', 'user', String(match));
  return { ok: true };
}

/** True when another active account already uses this PIN (PINs must be unique, since they identify the user). */
export async function pinTaken(pin: string, exceptUserId: number) {
  if (matchesEnvOwnerPin(pin)) return true;
  const others = await query<{ pin_hash: string }>('SELECT pin_hash FROM users WHERE pin_hash IS NOT NULL AND id <> ?', [exceptUserId]);
  for (const o of others) if (await bcrypt.compare(pin, o.pin_hash)) return true;
  return false;
}

export async function pinSignInEnabled() {
  await ensureMigrated();
  if (envOwnerPin()) return true;
  const row = await queryOne<{ n: number }>('SELECT COUNT(*) AS n FROM users WHERE pin_hash IS NOT NULL AND is_active = 1');
  return Number(row?.n || 0) > 0;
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
  const row = await queryOne<{ id: number; name: string; email: string; role: Role; csrf_token: string; is_active: number; sid: string; stale: number; sections: string | null; grants: string | null }>(
    `SELECT u.id, u.name, u.email, u.role, u.is_active, u.sections, u.\`grants\`, s.csrf_token, s.id AS sid, (s.last_seen_at < NOW() - INTERVAL 5 MINUTE) AS stale
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.id = ? AND s.expires_at > NOW()`,
    [sha256(token)],
  );
  if (!row || !row.is_active) return null;
  if (row.stale) await execute('UPDATE sessions SET last_seen_at = NOW() WHERE id = ?', [row.sid]);
  return { id: row.id, name: row.name, email: row.email, role: row.role, csrf: row.csrf_token, sections: row.role === 'super_admin' ? null : parseSections(row.sections), grants: parseSections(row.grants) || [] };
}

/** For admin pages: to the login when signed out, to the dashboard when the section is not open for this person. */
export async function requireUser(check?: (u: SessionUser) => boolean): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect('/erp/login');
  // The address comes from middleware.ts, which sets (and overwrites) this header on every ERP request.
  const path = (await headers()).get('x-vc-erp-path');
  if ((check && !check(user)) || (path ? !mayOpen(user, path) : !!user.sections)) redirect('/erp?denied=1');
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
