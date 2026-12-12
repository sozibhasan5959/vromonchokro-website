import { getPool } from '@/lib/db';
import { adminGuard, handle } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';

// Sessions and login attempts are security data, not content; they are not exported.
const SKIP = new Set(['sessions', 'login_attempts']);

function lit(v: unknown): string {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number' || typeof v === 'bigint') return String(v);
  if (Buffer.isBuffer(v)) return `0x${v.toString('hex')}`;
  return "'" + String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\0/g, '\\0').replace(/\x1a/g, '\\Z') + "'";
}

export function GET(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.backup);
    const pool = getPool();
    const conn = await pool.getConnection();
    const enc = new TextEncoder();
    await logActivity(user.id, 'backup', 'database');
    const stream = new ReadableStream<Uint8Array>({
      async start(ctrl) {
        const out = (s: string) => ctrl.enqueue(enc.encode(s));
        try {
          out(`-- VromonChokro database backup\n-- Created ${new Date().toISOString()}\n-- Restore: mysql -u USER -p DBNAME < this-file.sql  (or phpMyAdmin > Import)\n\nSET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS = 0;\nSET time_zone = '+06:00';\n\n`);
          const [tables] = await conn.query<any[]>("SELECT TABLE_NAME AS t FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE' ORDER BY TABLE_NAME");
          for (const { t } of tables) {
            if (SKIP.has(t)) continue;
            const [[create]] = await conn.query<any[]>(`SHOW CREATE TABLE \`${t}\``);
            out(`DROP TABLE IF EXISTS \`${t}\`;\n${create['Create Table']};\n\n`);
            let offset = 0;
            for (;;) {
              const [rows] = await conn.query<any[]>({ sql: `SELECT * FROM \`${t}\` LIMIT 500 OFFSET ${offset}`, typeCast: true });
              if (!rows.length) break;
              const cols = Object.keys(rows[0]).map((c) => `\`${c}\``).join(', ');
              out(`INSERT INTO \`${t}\` (${cols}) VALUES\n${rows.map((r) => '(' + Object.values(r).map(lit).join(', ') + ')').join(',\n')};\n`);
              offset += rows.length;
              if (rows.length < 500) break;
            }
            out('\n');
          }
          out('SET FOREIGN_KEY_CHECKS = 1;\n');
          ctrl.close();
        } catch (e) {
          ctrl.error(e);
        } finally {
          conn.release();
        }
      },
    });
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
    return new Response(stream, { headers: { 'Content-Type': 'application/sql; charset=utf-8', 'Content-Disposition': `attachment; filename="vromonchokro-${stamp}.sql"`, 'Cache-Control': 'no-store' } });
  });
}
