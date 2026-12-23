import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';
import { queryOne } from '@/lib/db';
import { canEditDay, deleteReport, EDIT_DAYS, saveReport } from '@/lib/server/sales';

/**
 * POST { action: 'save', day, leads, calls, bookings_count, sales_amount, collected_amount, note, user_id? }
 * POST { action: 'delete', day, user_id? }
 * Everyone writes their own report (today and the last few days); admins can write or remove anyone's, any day.
 */
export function POST(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req);
    const b = await readJson(req);
    const head = can.assignTasks(user.role);
    const day = String(b.day || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(`${day}T00:00:00Z`))) throw new HttpError(422, 'Pick a day');
    const uid = b.user_id ? Number(b.user_id) : user.id;
    if (!Number.isInteger(uid) || uid <= 0) throw new HttpError(422, 'Choose a team member');
    if (uid !== user.id && !head) throw new HttpError(403, 'You can only write your own report');
    if (uid !== user.id && !(await queryOne('SELECT id FROM users WHERE id = ?', [uid]))) throw new HttpError(404, 'Team member not found');
    if (!canEditDay(day, head)) throw new HttpError(422, head ? 'A report cannot be for a future day' : `You can fill in or change your report for today and the last ${EDIT_DAYS} days. Ask an admin for older days.`);
    if (b.action === 'delete') {
      if (!head) throw new HttpError(403, 'Only admins can remove a report');
      await deleteReport(uid, day);
      await logActivity(user.id, 'delete', 'sales_report', `${uid}:${day}`);
      return json({ ok: true });
    }
    if (b.action !== 'save') throw new HttpError(400, 'Unknown action');
    const row = await saveReport(uid, day, b, user.id);
    await logActivity(user.id, 'update', 'sales_report', `${uid}:${day}`);
    return json({ ok: true, report: row });
  });
}
