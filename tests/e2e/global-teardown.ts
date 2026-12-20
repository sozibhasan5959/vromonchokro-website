import os from 'node:os';
import fs from 'node:fs';
import type { RowDataPacket } from 'mysql2';
import path from 'node:path';
import { db, E2E_EDITOR, E2E_EMAIL } from './db';

export default async function globalTeardown() {
  try { process.loadEnvFile?.('.env'); } catch { /* ignore */ }
  const conn = await db();
  // Deactivate instead of delete so activity-log history stays readable; sessions are removed.
  await conn.execute("UPDATE users SET is_active = 0 WHERE email IN (?, ?)", [E2E_EMAIL, E2E_EDITOR]);
  await conn.execute('DELETE s FROM sessions s JOIN users u ON u.id = s.user_id WHERE u.email IN (?, ?)', [E2E_EMAIL, E2E_EDITOR]);
  await conn.execute("DELETE FROM tours WHERE slug LIKE 'e2e-%'");
  await conn.execute("DELETE FROM blog_posts WHERE slug LIKE 'e2e-%'");
  await conn.execute("DELETE FROM enquiries WHERE name LIKE 'E2E %'");
  await conn.execute("DELETE FROM contact_messages WHERE name LIKE 'E2E %'");
  await conn.execute("DELETE FROM bookings WHERE name LIKE 'E2E %'");
  await conn.execute(`UPDATE payment_methods SET is_enabled = 0, config_json = '{"account_no":"","account_type":"Personal"}' WHERE code = 'bkash' AND config_json LIKE '%01700000000%'`);
  await conn.execute("UPDATE users SET is_active = 0, pin_hash = NULL WHERE name LIKE 'E2E Staff %'");
  // Round 3 tables (migration 006); ignore if not imported.
  await conn.execute("DELETE FROM offers WHERE promo_code LIKE 'E2E-%'").catch(() => {});
  await conn.execute("DELETE FROM memories WHERE name LIKE 'E2E %'").catch(() => {});
  await conn.execute("DELETE FROM expenses WHERE title LIKE 'E2E %'").catch(() => {});
  await conn.execute("UPDATE home_sections SET media_url = NULL WHERE section_key = 'featured_video' AND media_url LIKE '%aqz-KE-bpKQ%'").catch(() => {});
  await conn.execute("DELETE s FROM sessions s JOIN users u ON u.id = s.user_id WHERE u.name LIKE 'E2E Staff %'");
  // Round 4 (migration 008): tasks, status updates and profile photos of the test accounts.
  await conn.execute("DELETE FROM tasks WHERE title LIKE 'E2E %'").catch(() => {});
  await conn.execute('DELETE st FROM staff_status st JOIN users u ON u.id = st.user_id WHERE u.email IN (?, ?)', [E2E_EMAIL, E2E_EDITOR]).catch(() => {});
  const [av] = await conn.query<RowDataPacket[]>('SELECT avatar FROM users WHERE email IN (?, ?) AND avatar LIKE ?', [E2E_EMAIL, E2E_EDITOR, '/uploads/avatars/%']).catch(() => [[] as RowDataPacket[]] as const);
  // Same folders the app may use: the configured one, or ~/vromonchokro-data/uploads when that is inside the app.
  const dirs = [path.resolve(process.cwd(), process.env.UPLOAD_DIR || './storage/uploads'), path.join(os.homedir(), 'vromonchokro-data', 'uploads')];
  for (const r of av || []) for (const d of dirs) { try { fs.unlinkSync(path.join(d, String(r.avatar).slice('/uploads/'.length))); } catch { /* already gone */ } }
  await conn.execute('UPDATE users SET avatar = NULL, job_title = NULL WHERE email IN (?, ?)', [E2E_EMAIL, E2E_EDITOR]).catch(() => {});
  // Round 5 (migration 010): test rooms (their blocks go with them) and mock sheet sources.
  await conn.execute("DELETE FROM property_rooms WHERE name_en LIKE 'E2E %'").catch(() => {});
  await conn.execute("DELETE FROM availability_sources WHERE spreadsheet_id LIKE 'e2eSheet%'").catch(() => {});
  await conn.end();
}
