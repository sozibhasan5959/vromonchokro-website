import { cleanExtras, parseExtras, type Extra } from '@/lib/server/bookings';
import { execute, queryOne } from '@/lib/db';
import { notifyPerson } from '@/lib/server/booking-alerts';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, confirmPassword, logActivity } from '@/lib/server/auth';
import { parseId, readJson } from '@/lib/server/admin-resource';
import { BOOKING_STATUSES, addBookingNote, getBooking, recalcBooking } from '@/lib/server/bookings';
import { dateOrNull, money, staffId } from '@/lib/server/booking-admin';
import { cleanText } from '@/lib/server/sanitize';
import { TEMPLATES } from '@/components/invoice/Invoice';

const PRICE_FIELDS = ['unit_price', 'quantity', 'discount', 'extras', 'total', 'price_confirmed'];
const DETAIL_FIELDS = ['name', 'phone', 'email', 'address', 'check_in', 'check_out', 'adults', 'children', 'rooms', 'item_title', 'destination', 'min_pay_percent'];

export function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await adminGuard(req, can.manageBookings);
    const id = parseId((await params).id);
    const old = await getBooking(id);
    if (!old) throw new HttpError(404, 'Not found');
    const b = await readJson(req);
    const editing = Object.keys(b).some((k) => PRICE_FIELDS.includes(k) || DETAIL_FIELDS.includes(k) || k === 'status');
    if (editing && !can.editBookings(user)) throw new HttpError(403, 'Only reservations staff and admins can change booking details, prices or status.');
    const sets: string[] = [];
    const vals: (string | number | null)[] = [];
    const set = (col: string, v: string | number | null) => { sets.push(`${col} = ?`); vals.push(v); };
    const notes: string[] = [];

    if (b.status !== undefined && b.status !== old.status) {
      if (!(BOOKING_STATUSES as readonly string[]).includes(b.status)) throw new HttpError(422, 'Invalid status');
      set('status', b.status);
      if (b.status === 'confirmed' || b.status === 'completed') { set('awaiting_payment', 0); if (Number(old.awaiting_payment)) sets.push('submitted_at = NOW()', 'telegram_at = COALESCE(telegram_at, NOW())', 'alerted_at = COALESCE(alerted_at, NOW())'); }
      if (b.status === 'confirmed') {
        const by = (await staffId(b.confirmed_by)) ?? user.id;
        set('confirmed_by', by); sets.push('confirmed_at = NOW()');
      }
      if (b.status === 'cancelled') set('cancelled_reason', b.cancelled_reason ? cleanText(b.cancelled_reason, 255) : null);
      notes.push(`Status changed: ${old.status} → ${b.status}${b.cancelled_reason ? ` (${cleanText(b.cancelled_reason, 255)})` : ''}`);
    }
    if (b.confirmed_by !== undefined && b.status === undefined) { set('confirmed_by', await staffId(b.confirmed_by)); notes.push('Confirmed-by staff changed'); }
    const given: { to: number; what: string }[] = [];
    for (const [k, what, off] of [['assigned_to', 'Assigned to', 'No longer assigned to anyone'], ['checkout_staff', 'Check-out given to', 'Check-out no longer given to anyone']] as const) {
      if (b[k] === undefined) continue;
      const to = await staffId(b[k]);
      if (to === (old[k] ?? null)) continue;
      if (!can.assign(user)) throw new HttpError(403, 'You cannot give bookings to other people.');
      set(k, to);
      const who = to ? (await queryOne<{ name: string }>('SELECT name FROM users WHERE id = ?', [to]))?.name : null;
      notes.push(who ? `${what} ${who}` : off);
      if (to) given.push({ to, what: k === 'assigned_to' ? 'বুকিং আপনাকে দেওয়া হয়েছে' : 'চেক-আউট করার দায়িত্ব আপনার' });
    }
    if (b.min_pay_percent !== undefined) {
      const v = b.min_pay_percent === '' || b.min_pay_percent === null ? null : Number(b.min_pay_percent);
      if (v !== null && (!Number.isInteger(v) || v < 0 || v > 100)) throw new HttpError(422, 'Smallest payment: 0 to 100 percent');
      set('min_pay_percent', v);
      if (v !== (old.min_pay_percent ?? null)) notes.push(v === null ? 'Smallest payment: automatic' : `Smallest first payment: ${v}%`);
    }
    if (b.received_by !== undefined) { set('received_by', await staffId(b.received_by)); notes.push('Received-by staff changed'); }

    // Details
    for (const k of ['name', 'item_title', 'destination', 'address'] as const) if (b[k] !== undefined) { const v = cleanText(b[k], k === 'name' ? 120 : 255); if (k === 'name' && v.length < 2) throw new HttpError(422, 'Name is too short'); set(k, v || null); }
    if (b.phone !== undefined) { const v = String(b.phone).replace(/[\s-]/g, ''); if (!/^\+?\d{6,20}$/.test(v)) throw new HttpError(422, 'Invalid phone'); set('phone', v); }
    if (b.email !== undefined) { const v = String(b.email).trim(); if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) throw new HttpError(422, 'Invalid email'); set('email', v || null); }
    if (b.check_in !== undefined) set('check_in', dateOrNull(b.check_in, 'Check-in'));
    if (b.check_out !== undefined) set('check_out', dateOrNull(b.check_out, 'Check-out'));
    for (const k of ['adults', 'children', 'rooms'] as const) if (b[k] !== undefined) {
      const v = b[k] === '' || b[k] === null ? null : Number(b[k]);
      if (v !== null && (!Number.isInteger(v) || v < 0 || v > 1000)) throw new HttpError(422, `Invalid ${k}`);
      set(k, k === 'adults' ? Math.max(1, v ?? 1) : k === 'children' ? v ?? 0 : v);
    }

    // Pricing: total is always recomputed from lines - discount
    if (PRICE_FIELDS.some((k) => b[k] !== undefined)) {
      const unit = b.unit_price !== undefined ? (b.unit_price === '' || b.unit_price === null ? null : money(b.unit_price, 'Rate')) : old.unit_price === null ? null : Number(old.unit_price);
      const qty = b.quantity !== undefined ? Math.max(1, Math.min(1000, Number(b.quantity) || 1)) : Number(old.quantity || 1);
      const discount = b.discount !== undefined ? money(b.discount || 0, 'Discount') : Number(old.discount || 0);
      let extras: Extra[] = [];
      if (b.extras !== undefined) {
        extras = cleanExtras(b.extras);
        set('extras_json', JSON.stringify(extras));
      } else extras = parseExtras(old.extras_json);
      const subtotal = (unit || 0) * qty + extras.reduce((s, e) => s + Number(e.amount || 0), 0);
      set('unit_price', unit); set('quantity', qty); set('discount', discount); set('total', Math.max(0, Math.round((subtotal - discount) * 100) / 100));
      set('price_confirmed', b.price_confirmed === undefined ? 1 : b.price_confirmed ? 1 : 0);
      notes.push(`Price updated: total ${Math.max(0, subtotal - discount).toFixed(2)}`);
    }
    if (b.internal_note !== undefined) set('internal_note', cleanText(b.internal_note, 2000) || null);
    if (b.trip_plan !== undefined) { set('trip_plan', cleanText(b.trip_plan, 4000) || null); notes.push('Trip plan for the guest updated'); }
    if (b.invoice_template !== undefined) { if (b.invoice_template && !TEMPLATES.some((t) => t.v === b.invoice_template)) throw new HttpError(422, 'Unknown template'); set('invoice_template', b.invoice_template || null); }

    if (!sets.length) throw new HttpError(400, 'Nothing to update');
    await execute(`UPDATE bookings SET ${sets.join(', ')} WHERE id = ?`, [...vals, id]);
    if (PRICE_FIELDS.some((k) => b[k] !== undefined)) await recalcBooking(id);
    if (old.room_id) {
      const { ensureBlocks, releaseStay, settleStay } = await import('@/lib/server/availability');
      const newStatus = b.status !== undefined ? b.status : old.status;
      if (newStatus === 'cancelled' && old.status !== 'cancelled') await releaseStay(id);
      else if (newStatus !== 'cancelled' && (old.status === 'cancelled' || b.check_in !== undefined || b.check_out !== undefined)) await ensureBlocks(id);
      if (newStatus === 'confirmed' && old.status === 'pending') await settleStay(id, 'confirmed');
    }
    for (const n of notes) await addBookingNote(id, user.id, n);
    for (const g of given) await notifyPerson(g.to, user.id, { kind: 'assign', title: g.what, body: [old.name, old.item_title || old.destination, old.invoice_no].filter(Boolean).join(' · '), url: `/erp/bookings/${id}`, booking_id: id });
    await logActivity(user.id, 'update', 'booking', String(id), Object.keys(b));
    return json({ ok: true });
  });
}

/**
 * Delete a booking for good, with its payments, notes, documents and room holds.
 * Only the master admin (super admin) can, and only after re-entering their password.
 */
export function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await adminGuard(req, can.deleteBookings);
    const id = parseId((await params).id);
    const b = await readJson(req).catch(() => ({} as Record<string, unknown>));
    const check = await confirmPassword(user.id, String(b.password || ''));
    if (check === 'blocked') throw new HttpError(429, 'Too many wrong passwords. Try again in 15 minutes.');
    if (check === 'wrong') throw new HttpError(403, 'Wrong password. The booking was not deleted.');
    const old = await getBooking(id);
    if (!old) throw new HttpError(404, 'Not found');
    if (old.room_id) {
      // Frees the room and clears its marks in the Google Sheet, as a cancellation would.
      const { releaseStay } = await import('@/lib/server/availability');
      await releaseStay(id).catch((e) => console.error('[booking delete] release', e));
    }
    const { deleteAllDocs } = await import('@/lib/server/documents');
    await deleteAllDocs(id);
    await execute('DELETE FROM bookings WHERE id = ?', [id]);
    await logActivity(user.id, 'delete', 'booking', String(id), {
      invoice_no: old.invoice_no, name: old.name, phone: old.phone, item: old.item_title, total: old.total, paid: old.paid_amount, status: old.status,
    });
    return json({ ok: true });
  });
}
