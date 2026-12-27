import { query } from '@/lib/db';
import { adminGuard, handle } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { csvResponse, toCsv } from '@/lib/server/csv';

export function GET(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.use('subscribers'));
    const status = new URL(req.url).searchParams.get('status');
    const rows = await query<Record<string, any>>(
      `SELECT email, status, source, created_at FROM newsletter_subscribers ${status === 'active' || status === 'unsubscribed' ? 'WHERE status = ?' : ''} ORDER BY id DESC`,
      status === 'active' || status === 'unsubscribed' ? [status] : [],
    );
    await logActivity(user.id, 'export', 'subscribers', undefined, { count: rows.length });
    return csvResponse(`subscribers-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(['email', 'status', 'source', 'subscribed_at'], rows.map((r) => [r.email, r.status, r.source, r.created_at])));
  });
}
