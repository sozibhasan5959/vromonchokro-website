import { execute, queryOne } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { parseId, readJson } from '@/lib/server/admin-resource';
import { notifyPerson } from '@/lib/server/booking-alerts';
import { staffId } from '@/lib/server/booking-admin';
import { addRequestNote, getRequest, updateRequest } from '@/lib/server/dream';
import { REQUEST_STATUS } from '@/lib/dream';
import { dreamStaffSchema, fieldErrors } from '@/lib/validation';

type P = { params: Promise<{ id: string }> };

/** PATCH { status } or { assigned_to }: who handles it and how far it is. */
export function PATCH(req: Request, { params }: P) {
  return handle(async () => {
    const user = await adminGuard(req, can.customTours);
    const id = parseId((await params).id);
    const old = await getRequest(id);
    if (!old) throw new HttpError(404, 'Not found');
    const b = await readJson(req);
    if (b.status !== undefined && b.status !== old.status) {
      if (!REQUEST_STATUS[b.status]) throw new HttpError(422, 'Invalid status');
      await execute('UPDATE tour_requests SET status = ? WHERE id = ?', [b.status, id]);
      await addRequestNote(id, user.id, `Status: ${REQUEST_STATUS[old.status]} → ${REQUEST_STATUS[b.status]}`);
    }
    if (b.assigned_to !== undefined) {
      const to = await staffId(b.assigned_to);
      if (to !== old.assigned_to) {
        if (!can.assign(user)) throw new HttpError(403, 'You cannot give requests to other people.');
        await execute('UPDATE tour_requests SET assigned_to = ? WHERE id = ?', [to, id]);
        const who = to ? (await queryOne<{ name: string }>('SELECT name FROM users WHERE id = ?', [to]))?.name : null;
        await addRequestNote(id, user.id, who ? `Given to ${who}` : 'No longer given to anyone');
        await notifyPerson(to, user.id, { kind: 'assign', title: 'কাস্টম ট্যুর রিকোয়েস্ট আপনাকে দেওয়া হয়েছে', body: `${old.name} · ${old.stops.map((s) => s.place).join(', ') || old.reference}`, url: `/erp/custom-tours/${id}` });
      }
    }
    await logActivity(user.id, 'update', 'dream_tour', String(id), { status: b.status, assigned_to: b.assigned_to });
    return json({ ok: true });
  });
}

/** Correct or complete what the guest asked for. */
export function PUT(req: Request, { params }: P) {
  return handle(async () => {
    const user = await adminGuard(req, can.customTours);
    const id = parseId((await params).id);
    if (!(await getRequest(id))) throw new HttpError(404, 'Not found');
    const p = dreamStaffSchema.safeParse(await readJson(req));
    if (!p.success) throw new HttpError(422, 'Check the marked boxes.', fieldErrors(p.error));
    await updateRequest(id, p.data);
    await addRequestNote(id, user.id, 'Request details changed');
    await logActivity(user.id, 'update', 'dream_tour', String(id));
    return json({ ok: true, id });
  });
}

/** Spam or a duplicate: the super admin can remove it. Its tour plans stay. */
export function DELETE(req: Request, { params }: P) {
  return handle(async () => {
    const user = await adminGuard(req, can.deleteBookings);
    const id = parseId((await params).id);
    const r = await getRequest(id);
    if (!r) throw new HttpError(404, 'Not found');
    await execute('UPDATE tour_plans SET request_id = NULL WHERE request_id = ?', [id]);
    await execute('DELETE FROM tour_request_notes WHERE request_id = ?', [id]);
    await execute('DELETE FROM tour_requests WHERE id = ?', [id]);
    await logActivity(user.id, 'delete', 'dream_tour', String(id), { reference: r.reference, name: r.name });
    return json({ ok: true });
  });
}
