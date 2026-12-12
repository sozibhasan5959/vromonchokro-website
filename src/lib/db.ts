import 'server-only';
import mysql, { type Pool, type PoolConnection, type ResultSetHeader } from 'mysql2/promise';

// One pool per Node process. Hostinger runs a single persistent Node process, so this is reused across requests.
const g = globalThis as unknown as { __vcPool?: Pool };

function createPool(): Pool {
  if (!process.env.DB_HOST || !process.env.DB_USER || !process.env.DB_NAME) {
    throw new Error('Database is not configured. Set DB_HOST, DB_USER, DB_PASSWORD and DB_NAME.');
  }
  const pool = mysql.createPool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME,
    charset: 'utf8mb4_unicode_ci',
    connectionLimit: Number(process.env.DB_POOL_SIZE || 8),
    waitForConnections: true,
    enableKeepAlive: true,
    // Dates come back as 'YYYY-MM-DD HH:MM:SS' strings in Dhaka time; no silent timezone conversion.
    dateStrings: true,
    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: true } : undefined,
  });
  pool.on('connection', (conn) => {
    conn.query("SET time_zone = '+06:00'");
  });
  return pool;
}

export function getPool(): Pool {
  if (!g.__vcPool) g.__vcPool = createPool();
  return g.__vcPool;
}

type Params = (string | number | boolean | null | Date | Buffer)[];

/** Parameterized SELECT. Never interpolate user input into `sql`. */
export async function query<T = Record<string, unknown>>(sql: string, params: Params = []): Promise<T[]> {
  const [rows] = await getPool().query(sql, params);
  return rows as T[];
}

export async function queryOne<T = Record<string, unknown>>(sql: string, params: Params = []): Promise<T | null> {
  const rows = await query<T>(sql, params);
  return rows[0] ?? null;
}

export async function execute(sql: string, params: Params = []): Promise<ResultSetHeader> {
  const [res] = await getPool().query(sql, params);
  return res as ResultSetHeader;
}

/** Runs `fn` inside a transaction; rolls back on any thrown error. */
export async function transaction<T>(fn: (conn: PoolConnection) => Promise<T>): Promise<T> {
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

/** SQL fragment: rows visible to the public (published, or scheduled and due). */
export const PUBLISHED = "(status = 'published' OR (status = 'scheduled' AND publish_at IS NOT NULL AND publish_at <= NOW()))";
