import { query } from '@/lib/db';
import { adminGuard, handle } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { csvResponse, toCsv } from '@/lib/server/csv';
import { bookingScope } from '@/lib/server/scope';
import { bookingWhere } from '@/lib/server/bookings';

export function GET(req: Request) {
  return handle(async () => {
    const user = await adminGuard(req, can.manageBookings);
    const w = bookingWhere(Object.fromEntries(new URL(req.url).searchParams.entries()), bookingScope(user));
    const rows = await query<Record<string, any>>(
      `SELECT b.*, r.name AS received_name, a.name AS assigned_name, c.name AS confirmed_name FROM bookings b
         LEFT JOIN users r ON r.id = b.received_by LEFT JOIN users a ON a.id = b.assigned_to LEFT JOIN users c ON c.id = b.confirmed_by
         ${w.sql} ORDER BY b.id DESC LIMIT 20000`, w.params);
    const cols = ['invoice_no', 'created_at', 'status', 'payment_status', 'item_type', 'item_title', 'destination', 'name', 'phone', 'email', 'check_in', 'check_out', 'adults', 'children', 'rooms', 'total', 'paid_amount', 'currency', 'source', 'received_name', 'assigned_name', 'confirmed_name', 'confirmed_at'];
    await logActivity(user.id, 'export', 'bookings', undefined, { count: rows.length });
    return csvResponse(`bookings-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(cols, rows.map((r) => cols.map((c) => r[c]))));
  });
}
