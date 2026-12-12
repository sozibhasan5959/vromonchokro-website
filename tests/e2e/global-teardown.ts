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
  await conn.end();
}
