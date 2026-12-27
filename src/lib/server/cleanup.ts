import 'server-only';
import { execute, query, queryOne } from '../db';
import { logActivity } from './auth';
import { addBookingNote, getBooking, recalcBooking } from './bookings';

/**
 * Deleting for good: one wrong record, a few picked ones, or whole kinds of test data before the real start.
 * Only the super admin gets here, with their password (checked in the routes). The activity log keeps a line for each.
 */

export async function removeBooking(id: number, by: number): Promise<boolean> {
  const b = await getBooking(id);
  if (!b) return false;
  if (b.room_id && b.status !== 'cancelled') {
    // Frees the room and clears its marks in the Google Sheet, as a cancellation would.
    const { releaseStay } = await import('./availability');
    await releaseStay(id).catch((e) => console.error('[booking delete] release', e));
  }
  const { deleteAllDocs } = await import('./documents');
  await deleteAllDocs(id);
  // Things that only point at the booking by number: without this, a new booking could inherit them.
  await execute('DELETE FROM staff_alerts WHERE booking_id = ? OR url = ?', [id, `/erp/bookings/${id}`]);
  await execute("UPDATE tasks SET link_type = NULL, link_id = NULL WHERE link_type = 'booking' AND link_id = ?", [id]);
  await execute('UPDATE ai_chats SET booking_id = NULL, updated_at = updated_at WHERE booking_id = ?', [id]);
  await execute("UPDATE tour_plans SET booking_id = NULL, status = IF(status = 'booked', 'accepted', status) WHERE booking_id = ?", [id]);
  await execute("UPDATE tour_requests SET booking_id = NULL, status = IF(status = 'booked', 'offered', status) WHERE booking_id = ?", [id]);
  await execute('DELETE FROM bookings WHERE id = ?', [id]);
  await logActivity(by, 'delete', 'booking', String(id), {
    invoice_no: b.invoice_no, name: b.name, phone: b.phone, item: b.item_title, total: b.total, paid: b.paid_amount, status: b.status,
  });
  return true;
}

/** Deletes payments with their screenshots and counts paid and due of those bookings again. */
export async function removePayments(ids: number[], by: number): Promise<number> {
  const touched = new Set<number>();
  let n = 0;
  for (const id of ids) {
    const p = await queryOne<{ booking_id: number; amount: string; method: string; status: string; trx_id: string | null; proof_doc_id: number | null }>('SELECT booking_id, amount, method, status, trx_id, proof_doc_id FROM booking_payments WHERE id = ?', [id]);
    if (!p) continue;
    await execute('DELETE FROM booking_payments WHERE id = ?', [id]);
    if (p.proof_doc_id) { const { deleteDoc } = await import('./documents'); await deleteDoc(p.booking_id, p.proof_doc_id, { staff: by }); }
    await addBookingNote(p.booking_id, by, `Payment deleted: ${Number(p.amount).toFixed(2)} via ${p.method}${p.trx_id ? ` (${p.trx_id})` : ''}, was ${p.status}`);
    await logActivity(by, 'delete', 'payment', String(id), { booking: p.booking_id, amount: p.amount, method: p.method, trx_id: p.trx_id, status: p.status });
    touched.add(p.booking_id); n++;
  }
  for (const b of touched) await recalcBooking(b);
  return n;
}

export async function removeEnquiry(id: number, by: number): Promise<boolean> {
  const e = await queryOne<{ reference: string; name: string; phone: string }>('SELECT reference, name, phone FROM enquiries WHERE id = ?', [id]);
  if (!e) return false;
  await execute('DELETE FROM staff_alerts WHERE url = ?', [`/erp/enquiries/${id}`]);
  await execute("UPDATE tasks SET link_type = NULL, link_id = NULL WHERE link_type = 'enquiry' AND link_id = ?", [id]);
  await execute('DELETE FROM enquiries WHERE id = ?', [id]);
  await logActivity(by, 'delete', 'enquiry', String(id), e);
  return true;
}

export async function removeRequest(id: number, by: number): Promise<boolean> {
  const r = await queryOne<{ reference: string; name: string }>('SELECT reference, name FROM tour_requests WHERE id = ?', [id]);
  if (!r) return false;
  await execute('UPDATE tour_plans SET request_id = NULL WHERE request_id = ?', [id]);
  await execute('DELETE FROM staff_alerts WHERE url = ?', [`/erp/custom-tours/${id}`]);
  await execute('DELETE FROM tour_request_notes WHERE request_id = ?', [id]);
  await execute('DELETE FROM tour_requests WHERE id = ?', [id]);
  await logActivity(by, 'delete', 'dream_tour', String(id), r);
  return true;
}

const plain = (table: string, entity: string) => async (id: number, by: number) => {
  const r = await execute(`DELETE FROM ${table} WHERE id = ?`, [id]);
  if (r.affectedRows) await logActivity(by, 'delete', entity, String(id));
  return r.affectedRows > 0;
};

/** Lists where rows can be ticked and deleted together. */
export const PICKABLE: Record<string, (id: number, by: number) => Promise<boolean>> = {
  bookings: removeBooking,
  payments: async (id, by) => (await removePayments([id], by)) > 0,
  enquiries: removeEnquiry,
  requests: removeRequest,
  plans: plain('tour_plans', 'tour_plan'),
  messages: plain('contact_messages', 'contact_message'),
  chats: plain('ai_chats', 'ai_chat'),
};

type Kind = { key: string; group: string; label: string; hint: string; table: string; date: string; /** Deleted one by one with this; otherwise in one statement. */ one?: (id: number, by: number) => Promise<boolean> };
export const KINDS: Kind[] = [
  { key: 'bookings', group: 'Guests and money', label: 'Bookings', hint: 'With their payments, invoices, notes, documents and room dates. Rooms become free again.', table: 'bookings', date: 'created_at', one: removeBooking },
  { key: 'payments', group: 'Guests and money', label: 'Payments only', hint: 'Bookings stay and show the full amount as due again.', table: 'booking_payments', date: 'created_at', one: PICKABLE.payments },
  { key: 'enquiries', group: 'Guests and money', label: 'Enquiries', hint: 'With their notes.', table: 'enquiries', date: 'created_at', one: removeEnquiry },
  { key: 'requests', group: 'Guests and money', label: 'Dream tour requests', hint: 'With their notes.', table: 'tour_requests', date: 'created_at', one: removeRequest },
  { key: 'plans', group: 'Guests and money', label: 'Tour plans & quotations', hint: 'Links you sent to guests stop working.', table: 'tour_plans', date: 'created_at' },
  { key: 'messages', group: 'Guests and money', label: 'Contact messages', hint: '', table: 'contact_messages', date: 'created_at' },
  { key: 'chats', group: 'Guests and money', label: 'AI chats', hint: '', table: 'ai_chats', date: 'created_at' },
  { key: 'subscribers', group: 'Guests and money', label: 'Newsletter addresses', hint: '', table: 'newsletter_subscribers', date: 'created_at' },
  { key: 'expenses', group: 'Guests and money', label: 'Expenses', hint: '', table: 'expenses', date: 'created_at' },
  { key: 'tasks', group: 'Team', label: 'Tasks', hint: 'With their updates.', table: 'tasks', date: 'created_at' },
  { key: 'sales', group: 'Team', label: 'Daily sales reports', hint: '', table: 'sales_reports', date: 'day' },
  { key: 'attendance', group: 'Team', label: 'Attendance', hint: '', table: 'attendance', date: 'day' },
  { key: 'status', group: 'Team', label: 'Team status updates', hint: '', table: 'staff_status', date: 'created_at' },
  { key: 'alerts', group: 'Team', label: 'Old notifications', hint: '', table: 'staff_alerts', date: 'created_at' },
  { key: 'visits', group: 'Website', label: 'Visitor counts', hint: 'The analytics page starts again from zero.', table: 'site_visits', date: 'created_at' },
];
const upTo = (k: Kind, day: string | null) => (day ? { sql: `WHERE ${k.date} < ? + INTERVAL 1 DAY`, args: [day] } : { sql: '', args: [] as string[] });

export async function countKinds(day: string | null): Promise<Record<string, number>> {
  const n = await Promise.all(KINDS.map((k) => { const w = upTo(k, day); return query<{ n: number }>(`SELECT COUNT(*) AS n FROM ${k.table} ${w.sql}`, w.args).then((r) => Number(r[0].n)).catch(() => 0); }));
  return Object.fromEntries(KINDS.map((k, i) => [k.key, n[i]]));
}

/** Works for at most 20 seconds and says how many are left; the page calls again until nothing is. */
export async function clearKinds(keys: string[], day: string | null, restart: boolean, by: number): Promise<{ deleted: Record<string, number>; left: number }> {
  const end = Date.now() + 20_000;
  const deleted: Record<string, number> = {};
  let left = 0;
  // Bookings take their payments with them, so "payments only" has nothing left to do for those.
  for (const k of KINDS.filter((x) => keys.includes(x.key))) {
    const w = upTo(k, day);
    deleted[k.key] = 0;
    if (!k.one) {
      deleted[k.key] = (await execute(`DELETE FROM ${k.table} ${w.sql}`, w.args)).affectedRows;
      if (deleted[k.key]) await logActivity(by, 'clear', k.key, undefined, { deleted: deleted[k.key], up_to: day });
      continue;
    }
    const rows = await query<{ id: number }>(`SELECT id FROM ${k.table} ${w.sql} ORDER BY id`, w.args);
    for (const r of rows) {
      if (Date.now() > end) break;
      if (await k.one(r.id, by)) deleted[k.key]++;
    }
    const [{ n }] = await query<{ n: number }>(`SELECT COUNT(*) AS n FROM ${k.table} ${w.sql}`, w.args);
    left += Number(n);
    if (deleted[k.key]) await logActivity(by, 'clear', k.key, undefined, { deleted: deleted[k.key], up_to: day });
  }
  if (restart && !left && keys.includes('bookings')) {
    const [{ n }] = await query<{ n: number }>('SELECT COUNT(*) AS n FROM bookings');
    // Invoice numbers come from the booking id. With no booking left, the next one is number 1 again.
    if (!Number(n)) await execute('ALTER TABLE bookings AUTO_INCREMENT = 1').catch((e) => console.error('restart numbers', (e as Error).message));
  }
  return { deleted, left };
}
