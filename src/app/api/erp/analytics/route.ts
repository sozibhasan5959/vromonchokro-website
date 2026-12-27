import { adminGuard, handle, json } from '@/lib/server/api';
import { liveNow } from '@/lib/server/analytics';
import { can } from '@/lib/server/auth';

/** Who is on the website this moment. The analytics page asks every 10 seconds. */
export function GET(req: Request) {
  return handle(async () => { await adminGuard(req, can.use('analytics')); return json(await liveNow()); });
}
