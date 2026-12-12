import { z } from 'zod';
import { handle, HttpError, json } from '@/lib/server/api';
import { loginWithPin } from '@/lib/server/auth';
import { sameOrigin } from '@/lib/server/request';
import { readJson } from '@/lib/server/admin-resource';

const schema = z.object({ pin: z.string().regex(/^\d{1,20}$/) });

export function POST(req: Request) {
  return handle(async () => {
    if (!(await sameOrigin())) throw new HttpError(403, 'Security check failed. Reload the page and try again.');
    const parsed = schema.safeParse(await readJson(req));
    if (!parsed.success) throw new HttpError(422, 'Enter your PIN (digits only).');
    const res = await loginWithPin(parsed.data.pin);
    if (!res.ok) throw new HttpError(401, res.error);
    return json({ ok: true });
  });
}
