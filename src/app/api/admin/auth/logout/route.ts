import { handle, json } from '@/lib/server/api';
import { getSessionUser, logActivity, logout } from '@/lib/server/auth';
import { sameOrigin } from '@/lib/server/request';

export function POST() {
  return handle(async () => {
    // Logging out is harmless, but still refuse cross-site requests so other sites cannot sign admins out.
    if (!(await sameOrigin())) return json({ error: 'Forbidden' }, 403);
    const user = await getSessionUser();
    await logout();
    if (user) await logActivity(user.id, 'logout', 'user', String(user.id));
    return json({ ok: true });
  });
}
