import { execute } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { parseId, readJson } from '@/lib/server/admin-resource';
import { addRequestNote, cleanPlan, getPlan } from '@/lib/server/dream';
import { cleanText } from '@/lib/server/sanitize';
import { planTotals } from '@/lib/dream';

type P = { params: Promise<{ id: string }> };

/** Save the whole plan as it is on the screen. */
export function PUT(req: Request, { params }: P) {
  return handle(async () => {
    const user = await adminGuard(req, can.customTours);
    const id = parseId((await params).id);
    const old = await getPlan(id);
    if (!old) throw new HttpError(404, 'Not found');
    const b = await readJson(req);
    const title = cleanText(b.title, 200).trim();
    if (title.length < 2) throw new HttpError(422, 'Give the plan a title.', { title: 'Required' });
    const data = cleanPlan(b.data && typeof b.data === 'object' ? b.data : {});
    const valid = typeof b.valid_until === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.valid_until) ? b.valid_until : null;
    await execute('UPDATE tour_plans SET title = ?, name = ?, phone = ?, lang = ?, valid_until = ?, data = ?, total = ?, updated_by = ? WHERE id = ?',
      [title, cleanText(b.name, 120).trim(), cleanText(b.phone, 30).trim(), b.lang === 'en' ? 'en' : 'bn', valid, JSON.stringify(data), planTotals(data).total, user.id, id]);
    await logActivity(user.id, 'update', 'tour_plan', String(id), { total: planTotals(data).total });
    return json({ ok: true });
  });
}

/** PATCH { action: 'sent' | 'reopen' | 'close' } */
export function PATCH(req: Request, { params }: P) {
  return handle(async () => {
    const user = await adminGuard(req, can.customTours);
    const id = parseId((await params).id);
    const p = await getPlan(id);
    if (!p) throw new HttpError(404, 'Not found');
    const { action } = await readJson(req);
    if (action === 'sent') {
      if (!p.name) throw new HttpError(422, "Write the guest's name first.");
      await execute("UPDATE tour_plans SET status = IF(status IN ('draft','closed'), 'sent', status), sent_at = COALESCE(sent_at, NOW()) WHERE id = ?", [id]);
      if (p.request_id && p.status === 'draft') {
        await execute("UPDATE tour_requests SET status = 'offered' WHERE id = ? AND status IN ('new','planning')", [p.request_id]);
        await addRequestNote(p.request_id, user.id, `Tour plan ${p.plan_no} sent to the guest`);
      }
    } else if (action === 'close') await execute("UPDATE tour_plans SET status = 'closed' WHERE id = ? AND status <> 'booked'", [id]);
    else throw new HttpError(400, 'Unknown action');
    await logActivity(user.id, String(action), 'tour_plan', String(id));
    return json({ ok: true });
  });
}

/** A plan nobody sent yet can be deleted; a sent one can only be closed, because the guest may have the link. */
export function DELETE(req: Request, { params }: P) {
  return handle(async () => {
    const user = await adminGuard(req, can.customTours);
    const id = parseId((await params).id);
    const p = await getPlan(id);
    if (!p) throw new HttpError(404, 'Not found');
    if (p.status !== 'draft' && !can.deleteBookings(user)) throw new HttpError(422, 'This plan was already sent. Close it instead.');
    await execute('DELETE FROM tour_plans WHERE id = ?', [id]);
    await logActivity(user.id, 'delete', 'tour_plan', String(id), { plan_no: p.plan_no, title: p.title });
    return json({ ok: true });
  });
}
