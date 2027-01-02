import 'server-only';
import crypto from 'node:crypto';
import { execute, queryOne } from '../db';
import { clientIp, sameOrigin, userAgent } from './request';
import { rateLimit } from './rate-limit';
import { cleanText } from './sanitize';
import { HttpError } from './api';

export async function publicFormGuard(bucket: string, limit = 6, windowMs = 10 * 60_000) {
  if (!(await sameOrigin())) throw new HttpError(403, 'Invalid origin');
  const ip = await clientIp();
  const rl = rateLimit(`${bucket}:${ip}`, limit, windowMs);
  if (!rl.ok) throw new HttpError(429, 'tooMany', { retryAfter: rl.retryAfter });
  return ip;
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function newReference(): string {
  const d = new Date(Date.now() + 6 * 3600_000); // Dhaka date
  const ymd = d.toISOString().slice(2, 10).replace(/-/g, '');
  const rand = Array.from(crypto.randomBytes(4), (b) => ALPHABET[b % ALPHABET.length]).join('');
  return `VC-${ymd}-${rand}`;
}

const ITEM_TABLE: Record<string, { table: string; title: string; where?: string }> = {
  tour: { table: 'tours', title: 'COALESCE(title_bn, title_en)' },
  event: { table: 'events', title: 'COALESCE(title_bn, title_en)' },
  visa: { table: 'visas', title: 'COALESCE(title_bn, title_en)' },
  resort: { table: 'properties', title: 'COALESCE(name_bn, name_en)', where: "type = 'resort'" },
  houseboat: { table: 'properties', title: 'COALESCE(name_bn, name_en)', where: "type = 'houseboat'" },
  destination: { table: 'destinations', title: 'COALESCE(name_bn, name_en)' },
};

/** Resolve the item being enquired about from the DB (never trust a title sent by the browser). */
export async function resolveItem(type?: string, slug?: string): Promise<{ id: number; title: string } | null> {
  if (!type || !slug || !ITEM_TABLE[type]) return null;
  const t = ITEM_TABLE[type];
  return queryOne<{ id: number; title: string }>(
    `SELECT id, ${t.title} AS title FROM ${t.table} WHERE slug = ?${t.where ? ` AND ${t.where}` : ''} LIMIT 1`,
    [slug],
  );
}

export async function insertEnquiry(data: {
  kind: string; item_type?: string; item_id?: number | null; item_title?: string | null; name: string; phone: string; email?: string;
  destination?: string; travel_date?: string; adults: number; children: number; infants?: number; message?: string; locale: string; ip: string;
}): Promise<string> {
  const ua = await userAgent();
  for (let attempt = 0; attempt < 5; attempt++) {
    const ref = newReference();
    try {
      await execute(
        `INSERT INTO enquiries (reference, kind, item_type, item_id, item_title, name, phone, email, destination, travel_date, adults, children, infants, message, locale, ip, user_agent)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [ref, data.kind, data.item_type ?? null, data.item_id ?? null, data.item_title ?? null, cleanText(data.name, 120), data.phone,
          data.email ?? null, data.destination ? cleanText(data.destination, 160) : null, data.travel_date || null, data.adults, data.children, data.infants || 0,
          data.message ? cleanText(data.message, 3000) : null, data.locale, data.ip, ua],
      );
      await autoAssign(ref).catch((e) => console.error('autoAssign', (e as Error).message));
      return ref;
    } catch (err: unknown) {
      if ((err as { code?: string }).code !== 'ER_DUP_ENTRY') throw err;
    }
  }
  throw new Error('Could not allocate an enquiry reference');
}

/**
 * New website enquiries and questions go straight to a team member: the active support / reservations person with the
 * fewest open enquiries (admins only when there is nobody else). Turn off in Settings > Office & team.
 */
export async function autoAssign(reference: string) {
  const { getSettings } = await import('../repos/content');
  if ((await getSettings() as { office?: { auto_assign?: string } }).office?.auto_assign === 'off') return;
  const { can, staffWho } = await import('./auth');
  const able = await staffWho(can.manageEnquiries);
  const pick = async (roles: string[]) => {
    const ids = able.filter((u) => roles.includes(u.role)).map((u) => u.id);
    return ids.length ? queryOne<{ id: number; name: string }>(
      `SELECT u.id, u.name FROM users u WHERE u.id IN (${ids.map(() => '?').join(',')})
        ORDER BY (SELECT COUNT(*) FROM enquiries e WHERE e.assigned_to = u.id AND e.status IN ('new','contacted','follow_up')), u.id LIMIT 1`, ids) : null;
  };
  const who = (await pick(['support', 'reservations'])) || (await pick(['admin', 'super_admin']));
  if (!who) return;
  const e = await queryOne<{ id: number }>('SELECT id FROM enquiries WHERE reference = ? AND assigned_to IS NULL', [reference]);
  if (!e) return;
  await execute('UPDATE enquiries SET assigned_to = ? WHERE id = ?', [who.id, e.id]);
  await execute('INSERT INTO enquiry_notes (enquiry_id, user_id, note) VALUES (?, NULL, ?)', [e.id, `Auto-assigned to ${who.name}`]);
}
