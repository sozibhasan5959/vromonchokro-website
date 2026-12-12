import { z } from 'zod';
import { handle, HttpError, json } from '@/lib/server/api';
import { login } from '@/lib/server/auth';
import { sameOrigin } from '@/lib/server/request';
import { readJson } from '@/lib/server/admin-resource';

const schema = z.object({ email: z.string().email().max(190), password: z.string().min(1).max(200) });

export function POST(req: Request) {
  return handle(async () => {
    if (!(await sameOrigin())) throw new HttpError(403, 'Security check failed. Reload the page and try again.');
    const parsed = schema.safeParse(await readJson(req));
    if (!parsed.success) throw new HttpError(422, 'Enter your email and password.');
    const res = await login(parsed.data.email, parsed.data.password);
    if (!res.ok) throw new HttpError(401, res.error);
    return json({ ok: true });
  });
}
