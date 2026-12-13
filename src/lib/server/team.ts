import 'server-only';
import { execute, query, queryOne } from '../db';

export const PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;
export const TASK_STATUSES = ['todo', 'in_progress', 'done', 'cancelled'] as const;
export const PRESENCE = ['office', 'field', 'meeting', 'on_tour', 'remote', 'leave', 'off'] as const;
export type Presence = (typeof PRESENCE)[number];

export const PRESENCE_LABEL: Record<Presence, string> = {
  office: 'In office', field: 'Field work', meeting: 'Client meeting', on_tour: 'On tour with guests', remote: 'Working remotely', leave: 'On leave', off: 'Off duty',
};
export const TASK_STATUS_LABEL: Record<string, string> = { todo: 'To do', in_progress: 'In progress', done: 'Done', cancelled: 'Cancelled' };

export type StaffRow = { id: number; name: string; email: string; phone: string | null; job_title: string | null; avatar: string | null; role: string; last_login_at: string | null };
export type StatusRow = { id: number; user_id: number; presence: Presence; location: string | null; note: string | null; task_id: number | null; task_title?: string | null; lat: string | null; lng: string | null; created_at: string };

export const activeStaff = () =>
  query<StaffRow>('SELECT id, name, email, phone, job_title, avatar, role, last_login_at FROM users WHERE is_active = 1 ORDER BY name');

/** Latest status of every active staff member (one row each). */
export async function latestStatuses(): Promise<Map<number, StatusRow>> {
  const rows = await query<StatusRow>(
    `SELECT s.*, t.title AS task_title FROM staff_status s
       JOIN (SELECT user_id, MAX(id) AS id FROM staff_status GROUP BY user_id) m ON m.id = s.id
       LEFT JOIN tasks t ON t.id = s.task_id`,
  ).catch(() => []);
  return new Map(rows.map((r) => [r.user_id, r]));
}

export async function addStatus(userId: number, s: { presence?: Presence; location?: string | null; note?: string | null; task_id?: number | null; lat?: number | null; lng?: number | null }) {
  // Fields not given carry over from the last update, so "Started task X" keeps the person's place.
  const last = await queryOne<StatusRow>('SELECT * FROM staff_status WHERE user_id = ? ORDER BY id DESC LIMIT 1', [userId]);
  await execute('INSERT INTO staff_status (user_id, presence, location, note, task_id, lat, lng) VALUES (?, ?, ?, ?, ?, ?, ?)', [
    userId, s.presence ?? last?.presence ?? 'office',
    s.location !== undefined ? s.location : last?.location ?? null,
    s.note !== undefined ? s.note : null,
    s.task_id ?? null,
    s.lat !== undefined ? s.lat : null, s.lng !== undefined ? s.lng : null,
  ]);
}

/** Open work per person: tasks, enquiries and bookings assigned to them. */
export async function workload(): Promise<Map<number, { tasks: number; overdue: number; enquiries: number; bookings: number }>> {
  const [t, e, b] = await Promise.all([
    query<{ u: number; n: number; od: number }>("SELECT assigned_to AS u, COUNT(*) AS n, SUM(due_date IS NOT NULL AND due_date < CURDATE()) AS od FROM tasks WHERE status IN ('todo','in_progress') AND assigned_to IS NOT NULL GROUP BY assigned_to").catch(() => []),
    query<{ u: number; n: number }>("SELECT assigned_to AS u, COUNT(*) AS n FROM enquiries WHERE status IN ('new','contacted','follow_up') AND assigned_to IS NOT NULL GROUP BY assigned_to").catch(() => []),
    query<{ u: number; n: number }>("SELECT assigned_to AS u, COUNT(*) AS n FROM bookings WHERE status IN ('pending','confirmed') AND assigned_to IS NOT NULL GROUP BY assigned_to").catch(() => []),
  ]);
  const m = new Map<number, { tasks: number; overdue: number; enquiries: number; bookings: number }>();
  const get = (u: number) => m.get(u) || (m.set(u, { tasks: 0, overdue: 0, enquiries: 0, bookings: 0 }), m.get(u)!);
  for (const r of t) { get(r.u).tasks = Number(r.n); get(r.u).overdue = Number(r.od || 0); }
  for (const r of e) get(r.u).enquiries = Number(r.n);
  for (const r of b) get(r.u).bookings = Number(r.n);
  return m;
}

export const taskComment = (taskId: number, userId: number | null, body: string, kind: 'comment' | 'status' | 'assign' = 'comment') =>
  execute('INSERT INTO task_comments (task_id, user_id, body, kind) VALUES (?, ?, ?, ?)', [taskId, userId, body.slice(0, 4000), kind]);

/** "12 min ago" style, from a Dhaka-time 'YYYY-MM-DD HH:MM:SS' string. */
export function ago(v: string | null | undefined): string {
  if (!v) return 'never';
  const t = Date.parse(String(v).replace(' ', 'T') + '+06:00');
  if (Number.isNaN(t)) return String(v);
  const m = Math.max(0, Math.round((Date.now() - t) / 60000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? '' : 's'} ago`;
}
export const minutesSince = (v: string | null | undefined) => (v ? (Date.now() - Date.parse(String(v).replace(' ', 'T') + '+06:00')) / 60000 : Infinity);
