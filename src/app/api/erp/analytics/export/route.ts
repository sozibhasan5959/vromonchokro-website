import { adminGuard, handle } from '@/lib/server/api';
import { dayRows, rangeOf, visitorRows } from '@/lib/server/analytics';
import { can, logActivity } from '@/lib/server/auth';
import { csvResponse, toCsv } from '@/lib/server/csv';

/** ?kind=days or ?kind=visitors for the picked range. */
export function GET(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.use('analytics'));
    const sp = Object.fromEntries(new URL(req.url).searchParams.entries());
    const r = rangeOf(sp);
    await logActivity(user.id, 'export', 'analytics', undefined, { kind: sp.kind, from: r.from, to: r.to });
    if (sp.kind === 'visitors') {
      const { rows } = await visitorRows(r.from, r.to, sp.q || '', 1, 20000);
      return csvResponse(`visitors-${r.from}-to-${r.to}.csv`, toCsv(['ip', 'visitor', 'first_seen', 'last_seen', 'visits', 'pages_opened', 'device', 'browser', 'system', 'came_from', 'last_page'],
        rows.map((v) => [v.ip, v.visitor, v.first_at, v.last_at, v.visits, v.views, v.device, v.browser, v.os, v.source, v.last_path])));
    }
    const rows = await dayRows(r.from, r.to);
    return csvResponse(`visitors-by-day-${r.from}-to-${r.to}.csv`, toCsv(['day', 'visitors', 'visits', 'pages_opened', 'ip_addresses'], rows.map((d) => [d.d, d.visitors, d.visits, d.views, d.ips])));
  });
}
