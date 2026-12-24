import { chromium, type FullConfig } from '@playwright/test';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { db, E2E_EDITOR, E2E_EMAIL, STATE } from './db';

/**
 * Creates throwaway test accounts with random passwords generated for this run only
 * (nothing is hard-coded or committed), signs the admin in and saves the session.
 */
export default async function globalSetup(config: FullConfig) {
  try { process.loadEnvFile?.('.env'); } catch { /* env may come from the shell */ }
  const password = 'E2e' + crypto.randomBytes(12).toString('hex') + '7';
  const conn = await db();
  const hash = await bcrypt.hash(password, 10);
  for (const [email, role, name] of [[E2E_EMAIL, 'super_admin', 'E2E Admin'], [E2E_EDITOR, 'support', 'E2E Support']]) {
    await conn.execute(
      `INSERT INTO users (name, email, password_hash, role, is_active) VALUES (?, ?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), role = VALUES(role), is_active = 1, failed_logins = 0, locked_until = NULL`,
      [name, email, hash, role],
    );
  }
  await conn.execute("DELETE FROM login_attempts WHERE ip IN ('127.0.0.1', '::1', '::ffff:127.0.0.1', '0.0.0.0')");
  await conn.end();
  process.env.E2E_PASSWORD = password;

  const baseURL = config.projects[0].use.baseURL!;
  const browser = await chromium.launch();
  const page = await browser.newPage({ baseURL });
  await page.goto('/erp/login?method=email');
  await page.fill('#email', E2E_EMAIL);
  await page.fill('#password', password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL(/\/erp$/);
  // Other specs must not be covered by the new-booking popup; notifications.spec.ts removes this to test it.
  await page.evaluate(() => localStorage.setItem('vc-alerts-off', '1'));
  fs.mkdirSync('tests/e2e/.auth', { recursive: true });
  await page.context().storageState({ path: STATE });
  await browser.close();
}
