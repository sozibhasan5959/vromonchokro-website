import 'server-only';
import bcrypt from 'bcryptjs';
import { execute, query } from '../db';
import { pinProblems } from './pin-rules';

/**
 * Owner recovery without SSH or phpMyAdmin: set ERP_OWNER_PIN in the host's environment variables and restart.
 * The PIN becomes the sign-in PIN of the first super admin (the account created at first setup), whose lock
 * is cleared. Each value is applied once (users.pin_env_hash), so a PIN changed later in ERP > My account is
 * not overwritten on the next restart. Remove the variable after signing in. The PIN itself is never logged.
 */
export async function applyOwnerPin() {
  const pin = (process.env.ERP_OWNER_PIN || '').trim();
  if (!pin) return;
  const problem = pinProblems(pin);
  if (problem) { console.error(`[owner-pin] ERP_OWNER_PIN not applied: ${problem}`); return; }
  try {
    const [owner] = await query<{ id: number; email: string; pin_env_hash: string | null }>(
      "SELECT id, email, pin_env_hash FROM users WHERE role = 'super_admin' ORDER BY is_active DESC, id LIMIT 1",
    );
    if (!owner) { console.error('[owner-pin] ERP_OWNER_PIN not applied: no admin account exists yet. Use /erp/setup first.'); return; }
    if (owner.pin_env_hash && (await bcrypt.compare(pin, owner.pin_env_hash))) return; // this value was already applied
    const others = await query<{ pin_hash: string }>('SELECT pin_hash FROM users WHERE pin_hash IS NOT NULL AND id <> ?', [owner.id]);
    for (const o of others) {
      if (await bcrypt.compare(pin, o.pin_hash)) { console.error('[owner-pin] ERP_OWNER_PIN not applied: another account already uses this PIN. Choose a different one.'); return; }
    }
    const hash = await bcrypt.hash(pin, 12);
    await execute('UPDATE users SET pin_hash = ?, pin_env_hash = ?, is_active = 1, failed_logins = 0, locked_until = NULL WHERE id = ?', [hash, hash, owner.id]);
    // Earlier wrong PINs must not keep the owner locked out.
    await execute("DELETE FROM login_attempts WHERE email = '#pin' AND success = 0");
    await execute('INSERT INTO activity_logs (user_id, action, entity, entity_id, details) VALUES (?, ?, ?, ?, ?)', [owner.id, 'pin_set_from_env', 'user', String(owner.id), JSON.stringify({ by: 'ERP_OWNER_PIN' })]);
    const masked = owner.email.replace(/^(.{2}).*(@.*)$/, '$1***$2');
    console.log(`[owner-pin] Sign-in PIN set for the owner account (${masked}). Sign in at /erp/login, then remove ERP_OWNER_PIN.`);
  } catch (e) {
    console.error('[owner-pin] failed:', (e as Error).message);
  }
}
