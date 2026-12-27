import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can } from '@/lib/server/auth';
import { readJson } from '@/lib/server/admin-resource';
import { rateLimit } from '@/lib/server/rate-limit';
import { clientIp } from '@/lib/server/request';
import { askReset } from '@/lib/server/reset-requests';

/** A signed-in person asks the super admin for a new PIN or password. */
export function POST(req: Request) {
  return handle(async () => {
    const me = await adminGuard(req, can.team);
    if (!rateLimit(`erp-ask-reset:${me.id}`, 5, 15 * 60_000).ok) throw new HttpError(429, 'Already sent. Please wait a few minutes.');
    await askReset(me.id, 'account', String((await readJson(req)).note || ''), await clientIp());
    return json({ ok: true });
  });
}
