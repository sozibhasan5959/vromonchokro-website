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

/** Today's attendance of everyone, for the team board. */
export async function attendanceToday(day: string) {
  const rows = await query<{ user_id: number; check_in: string; check_out: string | null; status: string }>('SELECT user_id, check_in, check_out, status FROM attendance WHERE day = ?', [day]).catch(() => []);
  return new Map(rows.map((r) => [r.user_id, r]));
}

/** Open tasks in hand per person, most urgent first. */
export async function openTasks() {
  const rows = await query<{ id: number; title: string; status: string; assigned_to: number; due_date: string | null }>(
    `SELECT id, title, status, assigned_to, DATE_FORMAT(due_date, '%Y-%m-%d') AS due_date FROM tasks WHERE status IN ('todo','in_progress') AND assigned_to IS NOT NULL
      ORDER BY (status = 'in_progress') DESC, FIELD(priority,'urgent','high','normal','low'), due_date IS NULL, due_date LIMIT 500`).catch(() => []);
  const m = new Map<number, typeof rows>();
  for (const r of rows) m.set(r.assigned_to, [...(m.get(r.assigned_to) || []), r]);
  return m;
}

export type DayState = { group: 'working' | 'away' | 'out'; presence?: string; label: string; since?: string; fresh: boolean };
/**
 * What the board says about a person today. Attendance and the last status update are read together, and a status
 * from an earlier day is never shown as if it were now.
 */
export function dayState(day: string, s?: StatusRow, a?: { check_in: string; check_out: string | null; status: string }): DayState {
  const hm = (v: string) => { const [h, m] = v.slice(11, 16).split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
  const fresh = !!s && String(s.created_at).slice(0, 10) === day;
  const since = a && a.status !== 'leave' && a.status !== 'absent' ? `In ${hm(a.check_in)}${a.status === 'late' ? ' (late)' : ''}${a.check_out ? ` · out ${hm(a.check_out)}` : ''}` : undefined;
  if (a?.status === 'leave' || (fresh && s!.presence === 'leave')) return { group: 'away', presence: 'leave', label: 'On leave', fresh };
  if (a?.status === 'outside' && !fresh) return { group: 'away', label: a.check_out ? 'Outside, clocked out' : 'Clocked in outside the office', since, fresh };
  if (a?.status === 'absent') return { group: 'out', label: 'Absent today', fresh };
  if (a?.check_out && !(fresh && String(s!.created_at) > a.check_out)) return { group: 'out', presence: 'off', label: 'Finished for today', since, fresh };
  if (fresh) {
    const off = s!.presence === 'off';
    return { group: off ? 'out' : 'working', presence: s!.presence, label: PRESENCE_LABEL[s!.presence], since, fresh };
  }
  if (a) return { group: 'working', presence: 'office', label: 'Checked in', since, fresh };
  return { group: 'out', label: 'Not checked in yet', fresh };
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

export const taskComment = (taskId: number, userId: number | null, body: string, kind: 'comment' | 'status' | 'assign' = 'comment', progress: number | null = null) =>
  execute('INSERT INTO task_comments (task_id, user_id, body, kind, progress) VALUES (?, ?, ?, ?, ?)', [taskId, userId, body.slice(0, 4000), kind, progress]);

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
