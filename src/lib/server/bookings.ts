import 'server-only';
import crypto from 'node:crypto';
import { execute, query, queryOne } from '../db';
import { cleanText } from './sanitize';

export const BOOKING_STATUSES = ['pending', 'confirmed', 'completed', 'cancelled'] as const;
export const PAYMENT_STATUSES = ['unpaid', 'partial', 'paid', 'refunded'] as const;
export const ITEM_TYPES = ['tour', 'event', 'resort', 'houseboat', 'visa', 'custom'] as const;
export type ItemType = (typeof ITEM_TYPES)[number];
export type Booking = Record<string, any>;

export type Bookable = {
  key: string; type: Exclude<ItemType, 'custom'>; id: number; slug: string; title: string; title_bn: string; title_en: string;
  price: number | null; currency: string; location: string | null; duration: string | null;
};

const SOURCES: Record<Exclude<ItemType, 'custom'>, string> = {
  tour: `SELECT id, slug, title_bn, title_en, price_from AS price, currency, location_bn, location_en, duration_bn, duration_en, sort_order
           FROM tours WHERE status = 'published' OR (status = 'scheduled' AND publish_at <= NOW())`,
  event: `SELECT id, slug, title_bn, title_en, price_from AS price, currency, location_bn, location_en, duration_bn, duration_en, 0 AS sort_order
            FROM events WHERE status = 'published' AND (end_at IS NULL OR end_at >= NOW() OR start_at >= NOW())`,
  resort: `SELECT id, slug, name_bn AS title_bn, name_en AS title_en, price_from AS price, currency, location_bn, location_en, NULL AS duration_bn, NULL AS duration_en, sort_order
             FROM properties WHERE type = 'resort' AND status = 'published'`,
  houseboat: `SELECT id, slug, name_bn AS title_bn, name_en AS title_en, price_from AS price, currency, location_bn, location_en, NULL AS duration_bn, NULL AS duration_en, sort_order
                FROM properties WHERE type = 'houseboat' AND status = 'published'`,
  visa: `SELECT id, slug, title_bn, title_en, fee AS price, currency, country_bn AS location_bn, country_en AS location_en, processing_time_bn AS duration_bn, processing_time_en AS duration_en, sort_order
           FROM visas WHERE status = 'published'`,
};

function toBookable(type: Exclude<ItemType, 'custom'>, r: Record<string, any>, locale: string): Bookable {
  const en = locale === 'en';
  return {
    key: `${type}:${r.slug}`, type, id: r.id, slug: r.slug, title_bn: r.title_bn, title_en: r.title_en || r.title_bn,
    title: (en ? r.title_en : r.title_bn) || r.title_bn || r.title_en,
    price: r.price === null || r.price === undefined ? null : Number(r.price), currency: r.currency || 'BDT',
    location: (en ? r.location_en : r.location_bn) || r.location_bn || r.location_en || null,
    duration: (en ? r.duration_en : r.duration_bn) || r.duration_bn || r.duration_en || null,
  };
}

/** Everything a customer can pick in the booking form. Visa services are applied for through the enquiry form. */
export async function listBookables(locale: string): Promise<Bookable[]> {
  const out: Bookable[] = [];
  for (const type of ['tour', 'event', 'resort', 'houseboat'] as const) {
    const rows = await query<Record<string, any>>(`${SOURCES[type]} ORDER BY sort_order, id DESC LIMIT 200`);
    out.push(...rows.map((r) => toBookable(type, r, locale)));
  }
  return out;
}

/** Resolve the booked item from the database. Never trust a title or price sent by the browser. */
export async function resolveBookable(key: string | undefined, locale: string): Promise<Bookable | null> {
  const m = /^(tour|event|resort|houseboat|visa):([\wঀ-৿-]{1,160})$/.exec(key || '');
  if (!m) return null;
  const type = m[1] as Exclude<ItemType, 'custom'>;
  const row = await queryOne<Record<string, any>>(`SELECT * FROM (${SOURCES[type]}) x WHERE slug = ? LIMIT 1`, [m[2]]);
  return row ? toBookable(type, row, locale) : null;
}

/** Item details for invoices (location, duration), looked up live so edits in the ERP show up. */
export async function bookingItem(b: Booking, locale: string): Promise<Bookable | null> {
  if (!b.item_type || !b.item_slug || b.item_type === 'custom') return null;
  const t = b.item_type as Exclude<ItemType, 'custom'>;
  if (!SOURCES[t]) return null;
  const tables: Record<string, string> = { tour: 'tours', event: 'events', resort: 'properties', houseboat: 'properties', visa: 'visas' };
  const cols: Record<string, string> = {
    tour: 'id, slug, title_bn, title_en, price_from AS price, currency, location_bn, location_en, duration_bn, duration_en',
    event: 'id, slug, title_bn, title_en, price_from AS price, currency, location_bn, location_en, duration_bn, duration_en',
    resort: 'id, slug, name_bn AS title_bn, name_en AS title_en, price_from AS price, currency, location_bn, location_en, NULL AS duration_bn, NULL AS duration_en',
    houseboat: 'id, slug, name_bn AS title_bn, name_en AS title_en, price_from AS price, currency, location_bn, location_en, NULL AS duration_bn, NULL AS duration_en',
    visa: 'id, slug, title_bn, title_en, fee AS price, currency, country_bn AS location_bn, country_en AS location_en, processing_time_bn AS duration_bn, processing_time_en AS duration_en',
  };
  const row = b.item_id
    ? await queryOne<Record<string, any>>(`SELECT ${cols[t]} FROM ${tables[t]} WHERE id = ?`, [b.item_id])
    : await queryOne<Record<string, any>>(`SELECT ${cols[t]} FROM ${tables[t]} WHERE slug = ?`, [b.item_slug]);
  return row ? toBookable(t, row, locale) : null;
}

const dhakaNow = () => new Date(Date.now() + 6 * 3600_000);

export function formatInvoiceNo(id: number, createdAt?: string) {
  const d = createdAt ? createdAt.slice(2, 7).replace('-', '') : dhakaNow().toISOString().slice(2, 7).replace('-', '');
  return `VC-${d}-${String(id).padStart(5, '0')}`;
}

export type NewBooking = {
  item: Bookable | null; destination?: string; name: string; phone: string; email?: string; address?: string;
  check_in?: string; check_out?: string; adults: number; children: number; rooms?: number | null;
  preferred_payment?: string; customer_note?: string; locale: string; source?: string;
  ip?: string; user_agent?: string; created_by?: number | null; received_by?: number | null; enquiry_id?: number | null;
  unit_price?: number | null; quantity?: number; discount?: number; total?: number; price_confirmed?: boolean;
  promo_code?: string | null;
};

/** Create a booking with a sequential invoice number and an unguessable customer token. */
export async function createBooking(d: NewBooking): Promise<{ id: number; invoice_no: string; token: string }> {
  const unit = d.unit_price !== undefined ? d.unit_price : d.item?.price ?? null;
  const qty = d.quantity ?? Math.max(1, d.adults);
  const total = d.total !== undefined ? d.total : unit ? Math.max(0, unit * qty - (d.discount || 0)) : 0;
  const token = crypto.randomBytes(16).toString('hex');
  const res = await execute(
    `INSERT INTO bookings (token, item_type, item_id, item_title, item_slug, destination, name, phone, email, address, check_in, check_out,
       adults, children, rooms, unit_price, quantity, discount, total, currency, price_confirmed, preferred_payment, customer_note, source, locale,
       enquiry_id, received_by, created_by, ip, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [token, d.item?.type ?? 'custom', d.item?.id ?? null, d.item?.title ?? null, d.item?.slug ?? null,
      d.destination ? cleanText(d.destination, 160) : d.item?.location ?? null,
      cleanText(d.name, 120), d.phone, d.email || null, d.address ? cleanText(d.address, 255) : null,
      d.check_in || null, d.check_out || null, d.adults, d.children, d.rooms ?? null, unit, qty, d.discount || 0, total,
      d.item?.currency || 'BDT', d.price_confirmed ? 1 : 0, d.preferred_payment || null,
      d.customer_note ? cleanText(d.customer_note, 3000) : null, d.source || 'website', d.locale,
      d.enquiry_id ?? null, d.received_by ?? null, d.created_by ?? null, d.ip ?? null, d.user_agent?.slice(0, 255) ?? null],
  );
  const id = res.insertId;
  const invoice_no = formatInvoiceNo(id);
  await execute('UPDATE bookings SET invoice_no = ? WHERE id = ?', [invoice_no, id]);
  // Column added by migration 006; only touched when a promo code was used.
  if (d.promo_code) await execute('UPDATE bookings SET promo_code = ? WHERE id = ?', [d.promo_code, id]);
  return { id, invoice_no, token };
}

/** Recompute paid amount and payment status from verified payments. Call after any payment change. */
export async function recalcBooking(id: number) {
  const row = await queryOne<{ paid: string | null; refunded: string | null; total: string }>(
    `SELECT (SELECT COALESCE(SUM(amount), 0) FROM booking_payments WHERE booking_id = b.id AND status = 'verified') AS paid,
            (SELECT COALESCE(SUM(amount), 0) FROM booking_payments WHERE booking_id = b.id AND status = 'refunded') AS refunded, b.total
       FROM bookings b WHERE b.id = ?`, [id]);
  if (!row) return;
  const paid = Number(row.paid || 0) - Number(row.refunded || 0);
  const total = Number(row.total || 0);
  const status = paid <= 0 ? (Number(row.refunded) > 0 ? 'refunded' : 'unpaid') : total > 0 && paid >= total ? 'paid' : 'partial';
  await execute('UPDATE bookings SET paid_amount = ?, payment_status = ? WHERE id = ?', [Math.max(0, paid), status, id]);
  // Room bookings: once money is in, confirm and write the booking into the partner's sheet (runs once).
  if (paid > 0) {
    const { settleStay } = await import('./availability');
    await settleStay(id, 'paid').catch((e) => console.error('settleStay', (e as Error).message));
  }
}

export const getBooking = (id: number) => queryOne<Booking>('SELECT * FROM bookings WHERE id = ?', [id]);
export const getBookingByToken = (token: string) =>
  /^[a-f0-9]{32}$/.test(token) ? queryOne<Booking>('SELECT * FROM bookings WHERE token = ?', [token]) : Promise.resolve(null);

export async function bookingPayments(id: number, publicOnly = false) {
  return query<Record<string, any>>(
    `SELECT p.*, r.name AS recorded_name, c.name AS confirmed_name FROM booking_payments p
       LEFT JOIN users r ON r.id = p.recorded_by LEFT JOIN users c ON c.id = p.confirmed_by
      WHERE p.booking_id = ?${publicOnly ? " AND p.status IN ('pending','verified','refunded')" : ''} ORDER BY p.id`, [id]);
}

export type InvoiceLine = { label: string; qty: number; unit: number; amount: number };
export function invoiceTotals(b: Booking) {
  const lines: InvoiceLine[] = [];
  const unit = Number(b.unit_price || 0);
  if (unit) lines.push({ label: b.item_title || b.destination || 'Travel package', qty: Number(b.quantity || 1), unit, amount: unit * Number(b.quantity || 1) });
  let extras: { label: string; amount: number }[] = [];
  try { extras = JSON.parse(b.extras_json || '[]'); } catch { /* ignore */ }
  for (const e of extras) if (e && e.label) lines.push({ label: e.label, qty: 1, unit: Number(e.amount) || 0, amount: Number(e.amount) || 0 });
  const subtotal = lines.reduce((s, l) => s + l.amount, 0);
  const total = Number(b.total || 0);
  const paid = Number(b.paid_amount || 0);
  return { lines, subtotal, discount: Number(b.discount || 0), total, paid, due: Math.max(0, total - paid) };
}

export type BookingFilter = { q?: string; status?: string; pay?: string; staff?: string; from?: string; to?: string; type?: string };

export function bookingWhere(f: BookingFilter) {
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (f.status && (BOOKING_STATUSES as readonly string[]).includes(f.status)) { where.push('b.status = ?'); params.push(f.status); }
  if (f.pay && (PAYMENT_STATUSES as readonly string[]).includes(f.pay)) { where.push('b.payment_status = ?'); params.push(f.pay); }
  if (f.type && (ITEM_TYPES as readonly string[]).includes(f.type)) { where.push('b.item_type = ?'); params.push(f.type); }
  if (f.q) {
    const q = f.q.trim().slice(0, 80);
    where.push('(b.invoice_no LIKE ? OR b.name LIKE ? OR b.phone LIKE ? OR b.email LIKE ? OR b.item_title LIKE ? OR b.id IN (SELECT booking_id FROM booking_payments WHERE trx_id LIKE ?))');
    for (let i = 0; i < 6; i++) params.push(`%${q}%`);
  }
  if (/^\d+$/.test(f.staff || '')) { where.push('(b.assigned_to = ? OR b.received_by = ? OR b.confirmed_by = ?)'); params.push(Number(f.staff), Number(f.staff), Number(f.staff)); }
  if (f.from && /^\d{4}-\d{2}-\d{2}$/.test(f.from)) { where.push('b.created_at >= ?'); params.push(`${f.from} 00:00:00`); }
  if (f.to && /^\d{4}-\d{2}-\d{2}$/.test(f.to)) { where.push('b.created_at <= ?'); params.push(`${f.to} 23:59:59`); }
  return { sql: where.length ? 'WHERE ' + where.join(' AND ') : '', params };
}

export async function listBookings(f: BookingFilter, page: number) {
  const w = bookingWhere(f);
  const [{ n }] = await query<{ n: number }>(`SELECT COUNT(*) AS n FROM bookings b ${w.sql}`, w.params);
  const rows = await query<Booking>(
    `SELECT b.*, a.name AS assignee, r.name AS receiver,
            (SELECT COUNT(*) FROM booking_payments p WHERE p.booking_id = b.id AND p.status = 'pending') AS pending_payments
       FROM bookings b LEFT JOIN users a ON a.id = b.assigned_to LEFT JOIN users r ON r.id = b.received_by
       ${w.sql} ORDER BY b.id DESC LIMIT 30 OFFSET ${(Math.max(1, page) - 1) * 30}`, w.params);
  return { rows, total: Number(n), page, pages: Math.max(1, Math.ceil(Number(n) / 30)) };
}

export const staffList = () => query<{ id: number; name: string; role: string; job_title: string | null }>(
  'SELECT id, name, role, job_title FROM users WHERE is_active = 1 ORDER BY name');

export async function addBookingNote(bookingId: number, userId: number | null, note: string) {
  await execute('INSERT INTO booking_notes (booking_id, user_id, note) VALUES (?, ?, ?)', [bookingId, userId, cleanText(note, 3000)]);
}
