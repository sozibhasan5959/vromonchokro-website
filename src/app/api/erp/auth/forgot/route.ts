import { handle, HttpError, json } from '@/lib/server/api';
import { publicFormGuard } from '@/lib/server/public-forms';
import { rateLimit } from '@/lib/server/rate-limit';
import { readJson } from '@/lib/server/admin-resource';
import { askReset, findStaff } from '@/lib/server/reset-requests';

/**
 * "Forgot PIN or password" on the sign-in page. The answer is always the same, so nobody can use it to find out
 * who works here, and it changes nothing by itself: the super admin has to set the new PIN or password.
 */
export function POST(req: Request) {
  return handle(async () => {
    const ip = await publicFormGuard('erp-forgot', 5, 15 * 60_000);
    if (!rateLimit('erp-forgot:all', 40, 15 * 60_000).ok) throw new HttpError(429, 'Too many requests. Try again in a few minutes, or call the office.');
    const b = await readJson(req);
    const who = String(b.who || '').slice(0, 190);
    if (who.trim().length < 3) throw new HttpError(422, 'Write your name, phone number or e-mail.');
    const id = await findStaff(who);
    if (id) await askReset(id, 'login', String(b.note || ''), ip);
    return json({ ok: true });
  });
}
