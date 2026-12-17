import 'server-only';
import fs from 'node:fs';
import path from 'node:path';
import mysql from 'mysql2/promise';

/**
 * Applies pending migrations from 011 on when the app starts, so a redeploy is enough (no SSH needed).
 * Older migrations (001-010) load content and stay manual (`npm run db:migrate`). Every auto-applied migration
 * must be safe to re-run. A MySQL named lock keeps two app processes from running them at the same time.
 */
const AUTO_FROM = 11;

/** Runs autoMigrate once per process; also called from the ERP sign-in page in case the start-up hook did not run. */
let once: Promise<void> | null = null;
export function ensureMigrated() {
  return (once ??= autoMigrate());
}

export async function autoMigrate() {
  if (!process.env.DB_HOST || !process.env.DB_USER || !process.env.DB_NAME) return;
  const dir = path.resolve(process.cwd(), 'database/migrations');
  if (!fs.existsSync(dir)) return;
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql') && Number(f.split('_')[0]) >= AUTO_FROM).sort();
  if (!files.length) return;
  let conn: mysql.Connection | null = null;
  try {
    conn = await mysql.createConnection({
      host: process.env.DB_HOST || '127.0.0.1', port: Number(process.env.DB_PORT || 3306), user: process.env.DB_USER,
      password: process.env.DB_PASSWORD || '', database: process.env.DB_NAME, charset: 'utf8mb4_unicode_ci', multipleStatements: true, connectTimeout: 10000,
      ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: true } : undefined,
    });
    const [[lock]] = await conn.query<mysql.RowDataPacket[]>("SELECT GET_LOCK('vc_auto_migrate', 30) AS ok");
    if (!lock?.ok) return;
    await conn.query(`CREATE TABLE IF NOT EXISTS schema_migrations (version VARCHAR(190) NOT NULL PRIMARY KEY, applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
    const [rows] = await conn.query<mysql.RowDataPacket[]>('SELECT version FROM schema_migrations');
    const done = new Set(rows.map((r) => r.version));
    for (const f of files.filter((x) => !done.has(x))) {
      await conn.query(fs.readFileSync(path.join(dir, f), 'utf8'));
      await conn.query('INSERT IGNORE INTO schema_migrations (version) VALUES (?)', [f]);
      console.log(`[migrate] applied ${f}`);
    }
    await conn.query("SELECT RELEASE_LOCK('vc_auto_migrate')");
  } catch (e) {
    console.error('[migrate] automatic migration failed; run `npm run db:migrate`:', (e as Error).message);
  } finally {
    await conn?.end().catch(() => {});
  }
}
