import { execute } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';
import { cleanText } from '@/lib/server/sanitize';

/** Staff edit their own job title and phone (shown on the team board). */
export function PATCH(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.team);
    const b = await readJson(req);
    const phone = b.phone ? cleanText(String(b.phone), 30) : null;
    if (phone && !/^[+\d][\d\s-]{6,29}$/.test(phone)) throw new HttpError(422, 'Invalid phone number');
    await execute('UPDATE users SET job_title = ?, phone = ? WHERE id = ?', [b.job_title ? cleanText(String(b.job_title), 80) : null, phone, user.id]);
    await logActivity(user.id, 'update', 'profile', String(user.id));
    return json({ ok: true });
  });
}
