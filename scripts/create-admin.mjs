// Creates (or resets the password of) an administrator from the command line.
// Usage: npm run admin:create -- --email you@example.com --name "Your Name" [--role super_admin]
// The password is read from the ADMIN_PASSWORD env var or prompted for; it is never stored in the repo.
import readline from 'node:readline';
import bcrypt from 'bcryptjs';
import mysql from 'mysql2/promise';
import { dbConfig } from './db-config.mjs';

const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i > -1 ? process.argv[i + 1] : undefined; };
const email = (arg('email') || '').trim().toLowerCase();
const name = arg('name') || 'Administrator';
const role = arg('role') || 'super_admin';
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { console.error('Pass a valid --email'); process.exit(1); }
if (!['super_admin', 'admin', 'editor', 'support'].includes(role)) { console.error('Invalid --role'); process.exit(1); }

let password = process.env.ADMIN_PASSWORD;
if (!password) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  password = await new Promise((r) => rl.question('Password (min 12 chars): ', (a) => { rl.close(); r(a); }));
}
if (!password || password.length < 12) { console.error('Password must be at least 12 characters.'); process.exit(1); }

const hash = await bcrypt.hash(password, 12);
const conn = await mysql.createConnection(dbConfig());
await conn.execute(
  `INSERT INTO users (name, email, password_hash, role, is_active) VALUES (?, ?, ?, ?, 1)
   ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), role = VALUES(role), is_active = 1, failed_logins = 0, locked_until = NULL`,
  [name, email, hash, role],
);
console.log(`Administrator ${email} (${role}) is ready.`);
await conn.end();
