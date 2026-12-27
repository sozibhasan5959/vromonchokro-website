import { execute, queryOne } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { notifyPerson } from '@/lib/server/booking-alerts';
import { can, logActivity } from '@/lib/server/auth';
import { parseId, readJson } from '@/lib/server/admin-resource';
import { claim, ownEnquiry } from '@/lib/server/scope';
import { ENQ_STATUSES } from '@/lib/server/enquiries';

export function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await adminGuard(req, can.manageEnquiries);
    const id = parseId((await params).id);
    const b = await readJson(req);
    const old = await ownEnquiry(user, id);
    const sets: string[] = [];
    const vals: (string | number | null)[] = [];
    if (b.status !== undefined) {
      if (!(ENQ_STATUSES as readonly string[]).includes(b.status)) throw new HttpError(422, 'Invalid status');
      sets.push('status = ?'); vals.push(b.status);
    }
    if (b.assigned_to !== undefined) {
      const a = b.assigned_to === null || b.assigned_to === '' ? null : Number(b.assigned_to);
      if (a !== null && !(await queryOne('SELECT id FROM users WHERE id = ? AND is_active = 1', [a]))) throw new HttpError(422, 'Unknown user');
      if (a !== old.assigned_to && !can.assign(user) && !(a === user.id && !old.assigned_to)) throw new HttpError(403, 'You cannot give enquiries to other people.');
      sets.push('assigned_to = ?'); vals.push(a);
    }
    if (!sets.length) throw new HttpError(400, 'Nothing to update');
    await execute(`UPDATE enquiries SET ${sets.join(', ')} WHERE id = ?`, [...vals, id]);
    if (b.assigned_to === undefined) await claim(user, 'enquiry', old);
    // Status changes are also written to the enquiry's own timeline.
    if (b.status !== undefined && b.status !== old.status) {
      await execute('INSERT INTO enquiry_notes (enquiry_id, user_id, note) VALUES (?, ?, ?)', [id, user.id, `Status changed: ${old.status} → ${b.status}`]);
    }
    if (b.assigned_to !== undefined) {
      const a = b.assigned_to === null || b.assigned_to === '' ? null : Number(b.assigned_to);
      if (a !== old.assigned_to) {
        const who = a ? (await queryOne<{ name: string }>('SELECT name FROM users WHERE id = ?', [a]))?.name : null;
        await execute('INSERT INTO enquiry_notes (enquiry_id, user_id, note) VALUES (?, ?, ?)', [id, user.id, who ? `Assigned to ${who}` : 'Unassigned']);
        await notifyPerson(a, user.id, { kind: 'assign', title: 'কোয়েরি আপনাকে দেওয়া হয়েছে', body: [old.name, old.item_title || old.reference].filter(Boolean).join(' · '), url: `/erp/enquiries/${id}` });
      }
    }
    await logActivity(user.id, 'update', 'enquiry', String(id), b);
    return json({ ok: true });
  });
}
