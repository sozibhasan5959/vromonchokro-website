import 'server-only';
import crypto from 'node:crypto';
import { query } from '../db';

/** First-run setup is open only when no user exists AND the server has ADMIN_SETUP_TOKEN set. */
export async function setupState(): Promise<'open' | 'no-token' | 'done'> {
  const [{ n }] = await query<{ n: number }>('SELECT COUNT(*) AS n FROM users');
  if (Number(n) > 0) return 'done';
  return (process.env.ADMIN_SETUP_TOKEN || '').length >= 12 ? 'open' : 'no-token';
}

export function tokenMatches(given: string) {
  const expected = process.env.ADMIN_SETUP_TOKEN || '';
  const a = crypto.createHash('sha256').update(given).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return expected.length >= 12 && crypto.timingSafeEqual(a, b);
}
