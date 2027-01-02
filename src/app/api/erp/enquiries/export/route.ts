import { query } from '@/lib/db';
import { adminGuard, handle } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { csvResponse, toCsv } from '@/lib/server/csv';
import { enquiryScope } from '@/lib/server/scope';
import { enquiryWhere } from '@/lib/server/enquiries';

export function GET(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.manageEnquiries);
    const sp = new URL(req.url).searchParams;
    const w = enquiryWhere(Object.fromEntries(sp.entries()), enquiryScope(user));
    const rows = await query<Record<string, any>>(
      `SELECT e.*, u.name AS assignee FROM enquiries e LEFT JOIN users u ON u.id = e.assigned_to ${w.sql} ORDER BY e.id DESC LIMIT 20000`, w.params);
    const cols = ['reference', 'created_at', 'status', 'kind', 'item_title', 'name', 'phone', 'email', 'destination', 'travel_date', 'adults', 'children', 'infants', 'message', 'source', 'locale', 'assignee'];
    await logActivity(user.id, 'export', 'enquiries', undefined, { count: rows.length });
    return csvResponse(`enquiries-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(cols, rows.map((r) => cols.map((c) => r[c]))));
  });
}
