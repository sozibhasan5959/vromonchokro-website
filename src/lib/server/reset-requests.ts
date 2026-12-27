import 'server-only';
import { execute, query, queryOne } from '../db';
import { can, staffWho } from './auth';
import { notifyPerson } from './booking-alerts';
import { cleanText } from './sanitize';

/**
 * "I forgot my PIN / password" requests from staff. Only the super admin sees them: a popup in the ERP, a push on
 * their phone and a list on Staff & permissions. They never go to Telegram, because the whole team may be in that group.
 */
export type ResetRequest = { id: number; user_id: number; name: string; phone: string | null; job_title: string | null; pin_only: number; has_pin: number; note: string | null; via: string; created_at: string };

export const pendingResets = () => query<ResetRequest>(
  `SELECT r.id, r.user_id, u.name, u.phone, u.job_title, (u.email LIKE '%@staff.invalid') AS pin_only, (u.pin_hash IS NOT NULL) AS has_pin, r.note, r.via, r.created_at
     FROM reset_requests r JOIN users u ON u.id = r.user_id AND u.is_active = 1 WHERE r.status = 'pending' ORDER BY r.id DESC LIMIT 100`).catch(() => [] as ResetRequest[]);

/** One open request per person: asking again only refreshes it, and alerts again after 10 minutes at the earliest. */
export async function askReset(userId: number, via: 'login' | 'account', note: string, ip: string) {
  const u = await queryOne<{ name: string }>('SELECT name FROM users WHERE id = ? AND is_active = 1', [userId]);
  if (!u) return;
  const open = await queryOne<{ id: number; fresh: number }>("SELECT id, (created_at > NOW() - INTERVAL 10 MINUTE) AS fresh FROM reset_requests WHERE user_id = ? AND status = 'pending' LIMIT 1", [userId]);
  const text = cleanText(note, 250) || null;
  if (open) {
    await execute('UPDATE reset_requests SET note = COALESCE(?, note), via = ?, ip = ?, created_at = IF(? = 1, created_at, NOW()) WHERE id = ?', [text, via, ip, Number(open.fresh), open.id]);
    if (Number(open.fresh)) return;
  } else await execute('INSERT INTO reset_requests (user_id, note, via, ip) VALUES (?, ?, ?, ?)', [userId, text, via, ip]);
  for (const o of await staffWho(can.manageUsers)) await notifyPerson(o.id, userId, { kind: 'reset', title: `${u.name} নতুন PIN / পাসওয়ার্ড চেয়েছেন`, body: text || 'মনে নেই, নতুন করে সেট করে দিন।', url: '/erp/users#reset-requests' });
}

/** The staff account behind what someone typed on the sign-in page: e-mail, phone number or full name. Null unless exactly one matches. */
export async function findStaff(who: string): Promise<number | null> {
  const v = who.trim().toLowerCase().replace(/\s+/g, ' ');
  if (v.length < 3) return null;
  const num = (x: string) => x.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/\D/g, '').slice(-10);
  const users = await query<{ id: number; name: string; email: string; phone: string | null }>('SELECT id, name, email, phone FROM users WHERE is_active = 1');
  const hits = users.filter((u) => u.email.toLowerCase() === v || u.name.trim().toLowerCase().replace(/\s+/g, ' ') === v || (num(v).length === 10 && num(u.phone || '') === num(v)));
  return hits.length === 1 ? hits[0].id : null;
}

export const closeResets = (userId: number, by: number, status: 'done' | 'declined' = 'done') =>
  execute("UPDATE reset_requests SET status = ?, handled_by = ?, handled_at = NOW() WHERE user_id = ? AND status = 'pending'", [status, by, userId]).catch(() => null);

/** A super admin reset their own PIN or password without the old one: the other super admins hear about it. */
export async function tellOwners(me: { id: number; name: string }, what: string) {
  for (const o of await staffWho(can.manageUsers)) await notifyPerson(o.id, me.id, { kind: 'reset', title: `${me.name} নিজের ${what} রিসেট করেছেন`, body: 'আগেরটা ছাড়াই নতুন করে সেট করা হয়েছে।', url: '/erp/users' });
}
