// Applies pending SQL migrations in database/migrations in filename order.
// Usage: npm run db:migrate            apply pending migrations
//        npm run db:migrate -- --status list applied/pending only
import fs from 'node:fs';
import path from 'node:path';
import mysql from 'mysql2/promise';
import { dbConfig } from './db-config.mjs';

const dir = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../database/migrations');
const conn = await mysql.createConnection(dbConfig({ multipleStatements: true }));
await conn.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
  version VARCHAR(190) NOT NULL PRIMARY KEY,
  applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
const [rows] = await conn.query('SELECT version FROM schema_migrations');
const applied = new Set(rows.map((r) => r.version));
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
const pending = files.filter((f) => !applied.has(f));

if (process.argv.includes('--status')) {
  for (const f of files) console.log(`${applied.has(f) ? 'applied ' : 'pending '} ${f}`);
  await conn.end();
  process.exit(0);
}
if (!pending.length) console.log('Database is up to date.');
for (const f of pending) {
  const sql = fs.readFileSync(path.join(dir, f), 'utf8');
  process.stdout.write(`Applying ${f} ... `);
  try {
    // MySQL auto-commits DDL, so each migration must be written to be safely re-runnable (IF NOT EXISTS).
    await conn.query(sql);
    await conn.query('INSERT INTO schema_migrations (version) VALUES (?)', [f]);
    console.log('done');
  } catch (err) {
    console.log('FAILED');
    console.error(err.message);
    await conn.end();
    process.exit(1);
  }
}
await conn.end();
