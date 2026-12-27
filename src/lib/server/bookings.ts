import 'server-only';
import crypto from 'node:crypto';
import { execute, query, queryOne } from '../db';
import { cleanText } from './sanitize';
import { HttpError } from './api';
import { parsePackages } from '../tour-packages';

export const BOOKING_STATUSES = ['pending', 'confirmed', 'completed', 'cancelled'] as const;
export const PAYMENT_STATUSES = ['unpaid', 'partial', 'paid', 'refunded'] as const;
export const ITEM_TYPES = ['tour', 'event', 'resort', 'houseboat', 'visa', 'ticket', 'custom'] as const;
export type ItemType = (typeof ITEM_TYPES)[number];
export type Booking = Record<string, any>;

export type Bookable = {
  key: string; type: Exclude<ItemType, 'custom' | 'ticket'>; id: number; slug: string; title: string; title_bn: string; title_en: string;
  price: number | null; currency: string; location: string | null; duration: string | null;
};

const SOURCES: Record<Exclude<ItemType, 'custom' | 'ticket'>, string> = {
  tour: `SELECT id, slug, title_bn, title_en, price_from AS price, currency, location_bn, location_en, duration_bn, duration_en, sort_order, packages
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

function toBookable(type: Exclude<ItemType, 'custom' | 'ticket'>, r: Record<string, any>, locale: string): Bookable {
  const en = locale === 'en';
  return {
    key: `${type}:${r.slug}`, type, id: r.id, slug: r.slug, title_bn: r.title_bn, title_en: r.title_en || r.title_bn,
    title: (en ? r.title_en : r.title_bn) || r.title_bn || r.title_en,
    price: r.price === null || r.price === undefined ? null : Number(r.price), currency: r.currency || 'BDT',
    location: (en ? r.location_en : r.location_bn) || r.location_bn || r.location_en || null,
    duration: (en ? r.duration_en : r.duration_bn) || r.duration_bn || r.duration_en || null,
  };
}

/** One entry per package of a tour, priced as that package: key "tour:slug#package". */
function tourPackages(base: Bookable, raw: unknown, locale: string): Bookable[] {
  return parsePackages(raw).map((p) => ({
    ...base, key: `${base.key}#${p.key}`, price: p.price, title: `${base.title} · ${locale === 'en' ? p.name_en : p.name_bn}`,
    title_bn: `${base.title_bn} · ${p.name_bn}`, title_en: `${base.title_en} · ${p.name_en}`,
  }));
}

/** Everything a customer can pick in the booking form. Visa services are applied for through the enquiry form. */
export async function listBookables(locale: string, opts: { visa?: boolean } = {}): Promise<Bookable[]> {
  const out: Bookable[] = [];
  for (const type of (opts.visa ? ['tour', 'event', 'resort', 'houseboat', 'visa'] : ['tour', 'event', 'resort', 'houseboat']) as ('tour' | 'event' | 'resort' | 'houseboat' | 'visa')[]) {
    const rows = await query<Record<string, any>>(`${SOURCES[type]} ORDER BY sort_order, id DESC LIMIT 200`);
    for (const r of rows) { const b = toBookable(type, r, locale); out.push(b, ...(type === 'tour' ? tourPackages(b, r.packages, locale) : [])); }
  }
  return out;
}

/** Resolve the booked item from the database. Never trust a title or price sent by the browser. */
export async function resolveBookable(key: string | undefined, locale: string): Promise<Bookable | null> {
  const m = /^(tour|event|resort|houseboat|visa):([\wঀ-৿-]{1,160})(?:#([a-z0-9]{1,10}))?$/.exec(key || '');
  if (!m) return null;
  const type = m[1] as Exclude<ItemType, 'custom' | 'ticket'>;
  const row = await queryOne<Record<string, any>>(`SELECT * FROM (${SOURCES[type]}) x WHERE slug = ? LIMIT 1`, [m[2]]);
  if (!row) return null;
  const base = toBookable(type, row, locale);
  // A package that was renamed or repriced since the page was opened is not found: the guest has to look again.
  if (m[3]) return type === 'tour' ? tourPackages(base, row.packages, locale).find((p) => p.key === key) || null : null;
  return base;
}

/** Item details for invoices (location, duration), looked up live so edits in the ERP show up. */
export async function bookingItem(b: Booking, locale: string): Promise<Bookable | null> {
  if (!b.item_type || !b.item_slug || b.item_type === 'custom' || b.item_type === 'ticket') return null;
  const t = b.item_type as Exclude<ItemType, 'custom' | 'ticket'>;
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
  item: Bookable | null;
  /** What staff typed when it is not a saved package (item is null then). */
  item_type?: ItemType; item_title?: string;
  destination?: string; name: string; phone: string; email?: string; address?: string;
  check_in?: string; check_out?: string; adults: number; children: number; rooms?: number | null;
  preferred_payment?: string; customer_note?: string; locale: string; source?: string;
  ip?: string; user_agent?: string; created_by?: number | null; received_by?: number | null; enquiry_id?: number | null;
  unit_price?: number | null; quantity?: number; discount?: number; total?: number; price_confirmed?: boolean;
  promo_code?: string | null;
  /** The guest still has to pay: staff do not hear about it until then. */
  draft?: boolean; min_pay_percent?: number | null;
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
       enquiry_id, received_by, created_by, ip, user_agent, awaiting_payment, submitted_at, min_pay_percent)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, IF(? = 1, NULL, NOW()), ?)`,
    [token, d.item?.type ?? d.item_type ?? 'custom', d.item?.id ?? null, d.item?.title ?? (d.item_title ? cleanText(d.item_title, 200) : null), d.item?.slug ?? null,
      d.destination ? cleanText(d.destination, 160) : d.item?.location ?? null,
      cleanText(d.name, 120), d.phone, d.email || null, d.address ? cleanText(d.address, 255) : null,
      d.check_in || null, d.check_out || null, d.adults, d.children, d.rooms ?? null, unit, qty, d.discount || 0, total,
      d.item?.currency || 'BDT', d.price_confirmed ? 1 : 0, d.preferred_payment || null,
      d.customer_note ? cleanText(d.customer_note, 3000) : null, d.source || 'website', d.locale,
      d.enquiry_id ?? null, d.received_by ?? null, d.created_by ?? null, d.ip ?? null, d.user_agent?.slice(0, 255) ?? null, d.draft ? 1 : 0, d.draft ? 1 : 0, d.min_pay_percent ?? null],
  );
  const id = res.insertId;
  const invoice_no = formatInvoiceNo(id);
  await execute('UPDATE bookings SET invoice_no = ? WHERE id = ?', [invoice_no, id]);
  // Column added by migration 006; only touched when a promo code was used.
  if (d.promo_code) await execute('UPDATE bookings SET promo_code = ? WHERE id = ?', [d.promo_code, id]);
  // Telegram + phone notifications a moment later, once rooms and payment are saved. Unpaid forms stay silent.
  if (!d.draft) {
    const { queueBookingAlert } = await import('./booking-alerts');
    queueBookingAlert(id);
  }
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
  await execute(`UPDATE bookings SET paid_amount = ?, payment_status = ? WHERE id = ?`, [Math.max(0, paid), status, id]);
  if (paid > 0) {
    const { submitBooking } = await import('./booking-pay');
    await submitBooking(id);
  }
  // The guest already left and the last money just came in: the invoice is theirs now.
  if (status === 'paid') {
    const b = await getBooking(id);
    if (b?.checked_out_at && !b.invoice_released_at) await (await import('./booking-stay')).releaseInvoice(id, null).catch((e) => console.error('release invoice', (e as Error).message));
  }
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
    `SELECT p.*, r.name AS recorded_name, g.name AS received_name, c.name AS confirmed_name FROM booking_payments p LEFT JOIN users g ON g.id = p.received_by
       LEFT JOIN users r ON r.id = p.recorded_by LEFT JOIN users c ON c.id = p.confirmed_by
      WHERE p.booking_id = ?${publicOnly ? " AND p.status IN ('pending','verified','refunded')" : ''} ORDER BY p.id`, [id]);
}

export type LineGroup = 'package' | 'rooms' | 'service' | 'food' | 'transport' | 'ticket' | 'other';
export type InvoiceLine = { label: string; qty: number; unit: number; amount: number; group?: LineGroup; note?: string };
export const EXTRA_KINDS = ['service', 'food', 'transport', 'ticket', 'other'] as const;
export type ExtraKind = (typeof EXTRA_KINDS)[number];
/** A priced extra on a booking (guide, room cleaning, meals, transport, tickets…). Older rows only have label + amount. */
export type Extra = { label: string; amount: number; qty?: number; rate?: number; kind?: ExtraKind; unit?: string };

export function parseExtras(raw: unknown): Extra[] {
  let v: unknown = raw;
  if (typeof raw === 'string') { try { v = JSON.parse(raw || '[]'); } catch { v = []; } }
  return Array.isArray(v) ? (v as Extra[]).filter((e) => e && e.label) : [];
}

/** Validates extras sent by staff: amount = qty × rate when a rate is given. */
export function cleanExtras(list: unknown, max = 60): Extra[] {
  if (!Array.isArray(list) || list.length > max) throw new HttpError(422, 'Invalid extra lines');
  const out: Extra[] = [];
  for (const e of list as Record<string, unknown>[]) {
    const label = cleanText(e?.label, 120);
    if (!label) continue;
    const kind = (EXTRA_KINDS as readonly string[]).includes(String(e?.kind)) ? (e.kind as ExtraKind) : undefined;
    const qty = e?.qty === undefined || e?.qty === '' ? undefined : Number(e.qty);
    const rate = e?.rate === undefined || e?.rate === '' ? undefined : Number(e.rate);
    if (qty !== undefined && (!Number.isFinite(qty) || qty <= 0 || qty > 100000)) throw new HttpError(422, `Check the quantity of "${label}"`);
    if (rate !== undefined && (!Number.isFinite(rate) || rate < 0 || rate > 100_000_000)) throw new HttpError(422, `Check the price of "${label}"`);
    let amount = rate !== undefined ? Math.round(rate * (qty ?? 1) * 100) / 100 : Number(e?.amount || 0);
    if (!Number.isFinite(amount) || amount < 0 || amount > 100_000_000) throw new HttpError(422, `Check the amount of "${label}"`);
    amount = Math.round(amount * 100) / 100;
    out.push({ label, amount, ...(qty !== undefined ? { qty } : {}), ...(rate !== undefined ? { rate } : {}), ...(kind ? { kind } : {}), ...(e?.unit ? { unit: cleanText(e.unit, 40) } : {}) });
  }
  return out;
}

export type RoomInvoiceLine = { name: string; qty: number; price: number };
/** Rooms of a multi-room booking for the invoice (empty for other bookings). */
export async function bookingRoomLines(b: Booking, lang: string): Promise<RoomInvoiceLine[]> {
  if (!b.room_id) return [];
  const rows = await query<{ name_bn: string; name_en: string | null; qty: number; price: string }>(
    'SELECT r.name_bn, r.name_en, br.qty, br.price_per_night AS price FROM booking_rooms br JOIN property_rooms r ON r.id = br.room_id WHERE br.booking_id = ? ORDER BY br.id', [b.id]).catch(() => []);
  return rows.map((r) => ({ name: (lang === 'en' ? r.name_en : r.name_bn) || r.name_bn || r.name_en || '', qty: Number(r.qty), price: Number(r.price) }));
}

export function invoiceTotals(b: Booking, rooms: RoomInvoiceLine[] = []) {
  const lines: InvoiceLine[] = [];
  const unit = Number(b.unit_price || 0);
  const qty = Number(b.quantity || 1);
  const n = b.check_in && b.check_out ? Math.round((Date.parse(String(b.check_out).slice(0, 10)) - Date.parse(String(b.check_in).slice(0, 10))) / 86400000) || 1 : 0; // a day-long stay is charged as one night
  const roomSum = rooms.reduce((s, r) => s + r.qty * r.price, 0) * n;
  // Room bookings: one line per room type, as long as they still add up to the booking's price.
  if (rooms.length && n > 0 && Math.abs(roomSum - unit * qty) < 1) {
    for (const r of rooms) lines.push({ group: 'rooms', label: r.name, note: `${r.qty} × ${String(b.check_in).slice(0, 10) === String(b.check_out).slice(0, 10) ? 'day' : n}`, qty: r.qty * n, unit: r.price, amount: r.qty * r.price * n });
  } else if (unit) lines.push({ group: 'package', label: b.item_title || b.destination || 'Travel package', qty, unit, amount: unit * qty });
  for (const e of parseExtras(b.extras_json)) {
    const q = e.qty ?? 1;
    lines.push({ group: e.kind || 'other', label: e.label, note: e.unit, qty: q, unit: e.rate ?? (q ? Number(e.amount) / q : Number(e.amount)), amount: Number(e.amount) || 0 });
  }
  const subtotal = lines.reduce((s, l) => s + l.amount, 0);
  const total = Number(b.total || 0);
  const paid = Number(b.paid_amount || 0);
  return { lines, subtotal, discount: Number(b.discount || 0), total, paid, due: Math.max(0, total - paid) };
}

export type BookingFilter = { q?: string; status?: string; pay?: string; staff?: string; from?: string; to?: string; type?: string; stage?: string };

/** scope: whose bookings may be shown (bookingScope in scope.ts). */
export function bookingWhere(f: BookingFilter, scope = '1 = 1') {
  const where: string[] = [scope];
  const params: (string | number)[] = [];
  // Drafts (guest has not paid yet) have their own tab; every other view leaves them out.
  if (f.stage === 'unpaid') where.push("b.awaiting_payment = 1 AND b.status <> 'cancelled'");
  else where.push('b.awaiting_payment = 0');
  if (f.status && (BOOKING_STATUSES as readonly string[]).includes(f.status)) { where.push('b.status = ?'); params.push(f.status); }
  if (f.pay === 'due') where.push("b.status <> 'cancelled' AND b.total > b.paid_amount");
  if (f.pay && (PAYMENT_STATUSES as readonly string[]).includes(f.pay)) { where.push('b.payment_status = ?'); params.push(f.pay); }
  if (f.type && (ITEM_TYPES as readonly string[]).includes(f.type)) { where.push('b.item_type = ?'); params.push(f.type); }
  if (f.q) {
    const q = f.q.trim().slice(0, 80);
    where.push('(b.invoice_no LIKE ? OR b.name LIKE ? OR b.phone LIKE ? OR b.email LIKE ? OR b.item_title LIKE ? OR b.id IN (SELECT booking_id FROM booking_payments WHERE trx_id LIKE ?))');
    for (let i = 0; i < 6; i++) params.push(`%${q}%`);
  }
  if (f.staff === 'none') where.push("b.assigned_to IS NULL AND b.status IN ('pending','confirmed')");
  if (/^\d+$/.test(f.staff || '')) { where.push('(b.assigned_to = ? OR b.checkout_staff = ? OR b.received_by = ? OR b.confirmed_by = ?)'); params.push(Number(f.staff), Number(f.staff), Number(f.staff), Number(f.staff)); }
  if (f.from && /^\d{4}-\d{2}-\d{2}$/.test(f.from)) { where.push('b.created_at >= ?'); params.push(`${f.from} 00:00:00`); }
  if (f.to && /^\d{4}-\d{2}-\d{2}$/.test(f.to)) { where.push('b.created_at <= ?'); params.push(`${f.to} 23:59:59`); }
  return { sql: where.length ? 'WHERE ' + where.join(' AND ') : '', params };
}

export async function listBookings(f: BookingFilter, page: number, scope?: string) {
  page = Math.max(1, Math.floor(page) || 1);
  const w = bookingWhere(f, scope);
  const [{ n }] = await query<{ n: number }>(`SELECT COUNT(*) AS n FROM bookings b ${w.sql}`, w.params);
  const rows = await query<Booking>(
    `SELECT b.*, a.name AS assignee, r.name AS receiver,
            (SELECT COUNT(*) FROM booking_payments p WHERE p.booking_id = b.id AND p.status = 'pending') AS pending_payments
       FROM bookings b LEFT JOIN users a ON a.id = b.assigned_to LEFT JOIN users r ON r.id = b.received_by
       ${w.sql} ORDER BY COALESCE(b.submitted_at, b.created_at) DESC, b.id DESC LIMIT 30 OFFSET ${(Math.max(1, page) - 1) * 30}`, w.params);
  return { rows, total: Number(n), page, pages: Math.max(1, Math.ceil(Number(n) / 30)) };
}

export const staffList = () => query<{ id: number; name: string; role: string; job_title: string | null }>(
  'SELECT id, name, role, job_title FROM users WHERE is_active = 1 ORDER BY name');

export async function addBookingNote(bookingId: number, userId: number | null, note: string) {
  await execute('INSERT INTO booking_notes (booking_id, user_id, note) VALUES (?, ?, ?)', [bookingId, userId, cleanText(note, 3000)]);
}
