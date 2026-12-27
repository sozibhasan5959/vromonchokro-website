import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { parseId, readJson } from '@/lib/server/admin-resource';
import { checkInGuest, checkOutGuest, undoStay } from '@/lib/server/booking-stay';

/** POST { action: 'check_in' | 'check_out' | 'undo', force? }. Also for the staff member this booking was given to, whatever their role. */
export function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await adminGuard(req, can.team);
    const id = parseId((await params).id);
    const b = await readJson(req);
    let out: { released?: boolean; mailed?: boolean } = {};
    if (b.action === 'check_in') await checkInGuest(id, user);
    else if (b.action === 'check_out') out = await checkOutGuest(id, user, b.force === true);
    else if (b.action === 'undo') await undoStay(id, user);
    else throw new HttpError(400, 'Unknown action');
    await logActivity(user.id, String(b.action), 'booking', String(id));
    return json({ ok: true, ...out });
  });
}
