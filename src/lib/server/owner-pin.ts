import 'server-only';
import crypto from 'node:crypto';
import { execute, queryOne } from '../db';
import { pinProblems } from './pin-rules';

/**
 * Owner sign-in PIN kept in the host's environment variables (ERP_OWNER_PIN), read on every sign-in:
 * set it and the owner can sign in at /erp/login with it; change it and the old PIN stops working at once;
 * delete it and only PINs saved in the ERP remain. It signs in as the first super admin (the account made at
 * first setup). Nothing is stored and the PIN is never logged or sent to the browser.
 */
export function envOwnerPin(): string | null {
  let pin = (process.env.ERP_OWNER_PIN || '').trim();
  // A value with # must be quoted where the host writes variables to a .env file (unquoted, # starts a comment there).
  // Quotes are removed here, so a quoted value also works where the host passes variables as they are.
  if (pin.length >= 2 && (pin[0] === '"' || pin[0] === "'") && pin.endsWith(pin[0])) pin = pin.slice(1, -1);
  if (!pin) return null;
  const problem = pinProblems(pin);
  if (problem) {
    if (!warned) { warned = true; console.error(`[owner-pin] ERP_OWNER_PIN ignored: ${problem}`); }
    return null;
  }
  return pin;
}
let warned = false;

const digest = (s: string) => crypto.createHash('sha256').update(s, 'utf8').digest();

/** Constant-time check of a typed PIN against ERP_OWNER_PIN. */
export function matchesEnvOwnerPin(pin: string): boolean {
  const env = envOwnerPin();
  return !!env && crypto.timingSafeEqual(digest(pin.trim()), digest(env));
}

/** The owner account ERP_OWNER_PIN signs into; re-enabled and unlocked, since the PIN proves ownership. */
export async function ownerForEnvPin(): Promise<number | null> {
  const owner = await queryOne<{ id: number }>("SELECT id FROM users WHERE role = 'super_admin' ORDER BY is_active DESC, id LIMIT 1");
  if (!owner) { console.error('[owner-pin] no admin account exists yet. Use /erp/setup first.'); return null; }
  await execute('UPDATE users SET is_active = 1, failed_logins = 0, locked_until = NULL WHERE id = ?', [owner.id]);
  return owner.id;
}
