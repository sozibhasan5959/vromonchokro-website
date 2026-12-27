import crypto from 'node:crypto';
import fs from 'node:fs';
import type { Page } from '@playwright/test';
import mysql from 'mysql2/promise';

// Test helper only: connects with the same DB_* variables the app uses (loaded from .env).
export async function db() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    dateStrings: true,
    timezone: '+06:00',
  });
  // NOW() and CURDATE() mean Dhaka time, as in the app; otherwise "today" differs between 00:00 and 06:00.
  await conn.query("SET time_zone = '+06:00'");
  return conn;
}

export const E2E_EMAIL = 'e2e-admin@example.test';
export const E2E_EDITOR = 'e2e-support@example.test';
export const STATE = 'tests/e2e/.auth/admin.json';

export const SHOT = 'public/brand/logo-dark.png';
export const newTrx = (p = 'E2E') => `${p}${crypto.randomBytes(5).toString('hex')}`.toUpperCase();
/** A guest's payment report as the payment page sends it: amount, TrxID, sender number and screenshot are all needed. */
export const proofForm = (f: { amount: number; trx_id?: string; sender?: string; method?: string }) => ({
  method: 'bkash', trx_id: newTrx(), sender: '01711111111', t: String(Date.now() - 5000), ...f, amount: String(f.amount),
  proof: { name: 'bkash.png', mimeType: 'image/png', buffer: fs.readFileSync(SHOT) },
});
/** Fills the proof part of the payment page. */
export async function fillProof(page: Page, trx = newTrx()) {
  await page.locator('#pay-trx').fill(trx);
  await page.locator('#pay-sender').fill('01711111111');
  await page.getByTestId('pay-shot').setInputFiles(SHOT);
}
