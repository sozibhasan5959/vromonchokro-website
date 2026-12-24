import 'server-only';
import crypto from 'node:crypto';
import webpush from 'web-push';
import { execute, query, queryOne } from '@/lib/db';
import { open, seal } from './secret-box';
import { siteUrl } from '@/lib/seo';

/**
 * Phone / desktop notifications for staff (Web Push). Works when the ERP app is closed: Android Chrome,
 * desktop Chrome / Edge / Firefox, and iPhone (iOS 16.4+) once the ERP is added to the Home Screen.
 * The server's VAPID key pair is made on first use and kept sealed in app_secrets.
 */
type Keys = { publicKey: string; privateKey: string };
let cache: Keys | null = null;

export async function vapidKeys(): Promise<Keys> {
  if (cache) return cache;
  const row = await queryOne<{ sealed: string }>("SELECT sealed FROM app_secrets WHERE name = 'web_push_vapid'");
  const k = open(row?.sealed);
  if (k?.publicKey && k?.privateKey) { cache = { publicKey: k.publicKey, privateKey: k.privateKey }; return cache; }
  const made = webpush.generateVAPIDKeys();
  await execute("INSERT IGNORE INTO app_secrets (name, sealed, meta) VALUES ('web_push_vapid', ?, ?)", [seal({ publicKey: made.publicKey, privateKey: made.privateKey }), JSON.stringify({ publicKey: made.publicKey })]);
  // Another request may have won the race: use whatever is stored.
  const again = open((await queryOne<{ sealed: string }>("SELECT sealed FROM app_secrets WHERE name = 'web_push_vapid'"))?.sealed);
  cache = again?.publicKey ? { publicKey: again.publicKey, privateKey: again.privateKey } : made;
  return cache;
}

const hash = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

export type Sub = { endpoint: string; keys: { p256dh: string; auth: string } };
export function validSub(v: unknown): Sub | null {
  const s = v as Sub;
  if (!s || typeof s.endpoint !== 'string' || s.endpoint.length > 700) return null;
  if (typeof s.keys?.p256dh !== 'string' || typeof s.keys?.auth !== 'string') return null;
  if (!/^[A-Za-z0-9_=-]{40,200}$/.test(s.keys.p256dh) || !/^[A-Za-z0-9_=-]{10,100}$/.test(s.keys.auth)) return null;
  if (!s.endpoint.startsWith('https://')) return null;
  return s;
}

export async function saveSub(userId: number, s: Sub, device: string) {
  await execute(
    `INSERT INTO push_subscriptions (user_id, endpoint, endpoint_hash, p256dh, auth, device) VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), p256dh = VALUES(p256dh), auth = VALUES(auth), device = VALUES(device), fail_count = 0`,
    [userId, s.endpoint, hash(s.endpoint), s.keys.p256dh, s.keys.auth, device.slice(0, 160)]);
}
export const removeSub = (userId: number, endpoint: string) => execute('DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint_hash = ?', [userId, hash(endpoint)]);
export const subCount = async (userId: number) => Number((await queryOne<{ n: number }>('SELECT COUNT(*) AS n FROM push_subscriptions WHERE user_id = ?', [userId]))?.n || 0);

export type PushPayload = { title: string; body: string; url: string; tag?: string };

/** Send to every device of these staff. Dead subscriptions (gone / expired) are removed. */
export async function pushTo(userIds: number[], payload: PushPayload): Promise<{ sent: number; failed: number }> {
  if (!userIds.length) return { sent: 0, failed: 0 };
  const subs = await query<{ id: number; endpoint: string; p256dh: string; auth: string }>(
    `SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id IN (${userIds.map(() => '?').join(',')})`, userIds);
  if (!subs.length) return { sent: 0, failed: 0 };
  const k = await vapidKeys();
  const subject = siteUrl();
  let sent = 0, failed = 0;
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), {
        TTL: 24 * 3600, urgency: 'high', topic: payload.tag?.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) || undefined,
        vapidDetails: { subject: subject.startsWith('https://') ? subject : 'mailto:noreply@vromonchokro.com', publicKey: k.publicKey, privateKey: k.privateKey },
        timeout: 10_000,
      });
      sent++;
      await execute('UPDATE push_subscriptions SET last_ok_at = NOW(), fail_count = 0 WHERE id = ?', [s.id]);
    } catch (e) {
      failed++;
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await execute('DELETE FROM push_subscriptions WHERE id = ?', [s.id]);
      else await execute('UPDATE push_subscriptions SET fail_count = fail_count + 1 WHERE id = ?', [s.id]);
      await execute('DELETE FROM push_subscriptions WHERE id = ? AND fail_count >= 20', [s.id]);
    }
  }));
  return { sent, failed };
}
