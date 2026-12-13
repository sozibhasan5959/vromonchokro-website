import crypto from 'node:crypto';
import { json } from '@/lib/server/api';
import { syncDue } from '@/lib/server/availability';

/**
 * Optional: call every 5-10 minutes from a cron job (Hostinger cron or any uptime pinger)
 *   GET /api/cron/stay-sync?key=<CRON_SECRET>
 * Pages also sync on their own when visited, so this only keeps the calendar fresh between visits.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET || '';
  const key = new URL(req.url).searchParams.get('key') || '';
  const ok = secret.length >= 16 && key.length === secret.length && crypto.timingSafeEqual(Buffer.from(key), Buffer.from(secret));
  if (!ok) return json({ error: 'Not found' }, 404);
  return json({ ok: true, synced: await syncDue() });
}
