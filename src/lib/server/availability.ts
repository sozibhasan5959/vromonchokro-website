import 'server-only';
import type { PoolConnection } from 'mysql2/promise';
import { execute, query, queryOne, transaction } from '../db';
import { dhakaToday } from '../dates';
import { addDays, autoParse, nightsOf, parseDayBlocks, parseSheet, roomLikeNames, type SheetTab, INVOICE_RE, type GridMap, type Layout, type ListColumns, type ParseResult } from '../stay-parse';
import { a1, appendRow, connectionInfo, readAllTabs, readCells, readTab, sheetTitles, writeCells } from './google-sheets';
import { addBookingNote, createBooking, getBooking, resolveBookable, type Booking } from './bookings';
import { HttpError } from './api';

/**
 * Room availability for resorts and houseboats.
 *
 * A room has `units` identical rooms. A unit is taken on a night when room_blocks has a row for it:
 *  - source 'sheet':   read from the partner's Google Sheet (replaced on every sync)
 *  - source 'manual':  blocked by staff in the ERP
 *  - source 'booking': a website booking, counted only while it is "active" (see ACTIVE below)
 */

export type Room = {
  id: number; property_id: number; name_bn: string; name_en: string | null; sheet_label: string | null; units: number;
  max_guests: number | null; price_per_night: string | null; note_bn: string | null; note_en: string | null; is_active: number; sort_order: number;
};
export type Source = {
  id: number; property_id: number; enabled: number; spreadsheet_id: string; sheet_name: string | null; layout: Layout; header_row: number;
  list_columns: string | null; booked_words: string | null; free_words: string | null; write_mode: 'none' | 'mark_cell' | 'append_row';
  write_spreadsheet_id: string | null; write_sheet_name: string | null; sync_minutes: number; grid_map: string | null;
  last_synced_at: string | null; last_ok_at: string | null; last_error: string | null; last_summary: string | null;
};

export const HOLD_MINUTES = 30;
const MAX_NIGHTS = 30;
const HORIZON_DAYS = 400;

/** SQL: is booking `b` still holding its room? Paid, confirmed, payment in progress, or inside the hold window. */
export const ACTIVE = `(b.status <> 'cancelled' AND (b.status IN ('confirmed','completed') OR b.paid_amount > 0 OR b.hold_expires_at > NOW()
  OR EXISTS (SELECT 1 FROM booking_payments bp WHERE bp.booking_id = b.id AND (bp.status = 'pending' OR (bp.status = 'initiated' AND bp.created_at > NOW() - INTERVAL 90 MINUTE)))))`;

export const listRooms = (propertyId: number, activeOnly = false) =>
  query<Room>(`SELECT * FROM property_rooms WHERE property_id = ?${activeOnly ? ' AND is_active = 1' : ''} ORDER BY sort_order, id`, [propertyId]);
export const loadSource = (propertyId: number) => queryOne<Source>('SELECT * FROM availability_sources WHERE property_id = ?', [propertyId]);

export function listColumnsOf(s: Pick<Source, 'list_columns'>): ListColumns {
  try { return JSON.parse(s.list_columns || '{}') || {}; } catch { return {}; }
}
/** The layout in use (newer layouts are kept in list_columns._layout; the database column says dates_rows). */
export function layoutOf(s: Pick<Source, 'layout' | 'list_columns'>): Layout {
  return listColumnsOf(s)._layout === 'day_blocks' ? 'day_blocks' : s.layout;
}
export function gridOf(s: Pick<Source, 'grid_map'> | null): (GridMap & { tab?: string }) | null {
  try { return s?.grid_map ? JSON.parse(s.grid_map) : null; } catch { return null; }
}

/* ───────────────────────── Sync from Google Sheets ───────────────────────── */

export type SyncResult = { ok: boolean; summary: string; error?: string; unmatched?: string[]; tab?: string; parsed?: ParseResult };

/** Read and parse a source without saving anything (used by "Test" in the ERP and by sync). */
export async function readSource(src: Pick<Source, 'spreadsheet_id' | 'sheet_name' | 'layout' | 'header_row' | 'list_columns' | 'booked_words' | 'free_words'>, rooms: Room[]) {
  const lc = listColumnsOf(src);
  const today = dhakaToday();
  const from = addDays(today, -1), to = addDays(today, HORIZON_DAYS);
  if (layoutOf(src) === 'day_blocks') {
    // One tab per month: read them all, so a new month's tab is picked up without anyone touching the ERP.
    const tabs = await readAllTabs(src.spreadsheet_id);
    const parsed = parseDayBlocks(tabs, { ...src, layout: 'day_blocks', list_columns: lc }, rooms, from, to);
    const used = parsed.grid?.layout === 'day_blocks' ? parsed.grid.tabs : [];
    const tab = used.length ? `tabs ${used.join(', ')}` : `${tabs.length} tabs`;
    return { tab, values: (tabs.find((t) => used.includes(t.title)) || tabs[0])?.values || [], parsed, tabs: tabs.map((t) => t.title) };
  }
  if (src.sheet_name) {
    // A named tab: read the workbook (by link the CSV export knows tabs only by gid, not by name).
    const all = await readAllTabs(src.spreadsheet_id);
    const hit = all.find((t) => t.title === src.sheet_name);
    if (!hit) throw new Error(`No tab named "${src.sheet_name}". Tabs: ${all.map((t) => t.title).join(', ')}`);
    const parsed = parseSheet(hit.values, { ...src, list_columns: lc }, rooms, from, to);
    return { tab: hit.title, values: hit.values as (string | number)[][], parsed, tabs: all.map((t) => t.title) };
  }
  const { tab, values } = await readTab(src.spreadsheet_id, src.sheet_name, { gid: lc._gid });
  const parsed = parseSheet(values, { ...src, list_columns: lc }, rooms, from, to);
  return { tab, values, parsed, tabs: null as string[] | null };
}

const running = new Map<number, Promise<SyncResult>>();

/** Pull the sheet and replace this property's 'sheet' blocks. One sync per property at a time. */
export function syncProperty(propertyId: number): Promise<SyncResult> {
  const cur = running.get(propertyId);
  if (cur) return cur;
  const p = doSync(propertyId).finally(() => running.delete(propertyId));
  running.set(propertyId, p);
  return p;
}

/** Replace this property's 'sheet' blocks with what was read. Our own invoices in the sheet are skipped
 * (those bookings are already counted as 'booking' blocks, or were cancelled). */
async function storeSheetBlocks(propertyId: number, parsed: ParseResult) {
  const invoices = [...new Set(parsed.blocks.map((b) => b.invoice).filter(Boolean))] as string[];
  const own = new Set<string>();
  if (invoices.length) {
    const rows = await query<{ invoice_no: string }>(`SELECT invoice_no FROM bookings WHERE invoice_no IN (${invoices.map(() => '?').join(',')}) AND room_id IS NOT NULL`, invoices);
    rows.forEach((r) => own.add(r.invoice_no));
  }
  const blocks = parsed.blocks.filter((b) => !(b.invoice && own.has(b.invoice)));
  await transaction(async (conn) => {
    await conn.query(`DELETE rb FROM room_blocks rb JOIN property_rooms r ON r.id = rb.room_id WHERE r.property_id = ? AND rb.source = 'sheet'`, [propertyId]);
    for (let i = 0; i < blocks.length; i += 500) {
      const part = blocks.slice(i, i + 500);
      await conn.query(`INSERT INTO room_blocks (room_id, day, source) VALUES ${part.map(() => "(?, ?, 'sheet')").join(',')}`, part.flatMap((b) => [b.roomId, b.day]));
    }
  });
  return blocks;
}

export type ImportResult = {
  ok: true; layout: Layout; tab: string; rooms: { id: number; name: string; found: number }[]; created: string[];
  booked: number; unmatched: string[]; next: { day: string; room: string }[]; auto: boolean;
};

/**
 * One-step import: the whole sheet (from a link or an uploaded Excel/CSV file) → layout found automatically,
 * rooms created from the sheet when the property has none yet, booked days stored.
 * A link keeps updating by itself; an uploaded file is a snapshot (upload again after changes).
 */
export async function importSheet(propertyId: number, tabs: SheetTab[], origin: { link: string; spreadsheetId: string } | { file: string }): Promise<ImportResult> {
  const today = dhakaToday();
  const from = addDays(today, -1), to = addDays(today, HORIZON_DAYS);
  let rooms = await listRooms(propertyId);
  const created: string[] = [];
  let found = autoParse(tabs, {}, rooms, from, to);
  if (!rooms.length || 'error' in found || !Object.keys(found.parsed.matched).length) {
    // No (matching) rooms yet: read the room names from the sheet and add them.
    const discover = autoParse(tabs, {}, [], from, to);
    if ('error' in discover) throw new Error(discover.error);
    const known = new Set(rooms.flatMap((r) => [r.name_bn, r.name_en || '', r.sheet_label || ''].map((x) => x.trim().toLowerCase())));
    const names = [...new Set(roomLikeNames(discover.parsed.unmatched).map((n) => n.trim()))].filter((n) => !known.has(n.toLowerCase())).slice(0, 40);
    if (!names.length) throw new Error('No room names found in the sheet.');
    for (const [i, n] of names.entries()) {
      await execute('INSERT INTO property_rooms (property_id, name_bn, name_en, units, sort_order) VALUES (?, ?, ?, 1, ?)', [propertyId, n.slice(0, 160), /[a-z]/i.test(n) ? n.slice(0, 160) : null, rooms.length + i]);
      created.push(n);
    }
    rooms = await listRooms(propertyId);
    found = autoParse(tabs, {}, rooms, from, to);
    if ('error' in found) throw new Error(found.error);
  }
  const { parsed, layout } = found;
  const blocks = await storeSheetBlocks(propertyId, parsed);
  const tab = layout === 'day_blocks' && parsed.grid?.layout === 'day_blocks' ? parsed.grid.tabs.join(', ') : found.sheet_name || '';
  const where = 'link' in origin ? `"${tab}"` : `file ${origin.file}`;
  const summary = `${parsed.rows} rows read from ${where}, ${blocks.length} booked room-nights${parsed.unmatched.length ? `, ${parsed.unmatched.length} unknown room names` : ''}`;
  const lc = JSON.stringify(layout === 'day_blocks' ? { _layout: 'day_blocks' } : {});
  const cols = {
    enabled: 'link' in origin ? 1 : 0, spreadsheet_id: 'link' in origin ? origin.spreadsheetId : 'uploaded-file',
    sheet_name: (layout === 'day_blocks' ? null : found.sheet_name) ?? ('file' in origin ? origin.file.slice(0, 120) : null),
    layout: layout === 'day_blocks' ? 'dates_rows' : layout, header_row: found.header_row, list_columns: lc,
    booked_words: null, free_words: null, write_mode: 'none', write_spreadsheet_id: null, write_sheet_name: null,
    grid_map: JSON.stringify({ ...parsed.grid, tab }), last_summary: summary.slice(0, 255), last_error: null,
  };
  const names = Object.keys(cols);
  await execute(
    `INSERT INTO availability_sources (property_id, ${names.join(', ')}, last_synced_at, last_ok_at) VALUES (?, ${names.map(() => '?').join(', ')}, NOW(), NOW())
     ON DUPLICATE KEY UPDATE ${names.map((c) => `${c} = VALUES(${c})`).join(', ')}, last_synced_at = NOW(), last_ok_at = NOW()`,
    [propertyId, ...Object.values(cols)]);
  const byId = new Map(rooms.map((r) => [r.id, r.name_en || r.name_bn]));
  return {
    ok: true, layout, tab, created, booked: blocks.length, unmatched: parsed.unmatched, auto: 'link' in origin,
    rooms: rooms.map((r) => ({ id: r.id, name: r.name_en || r.name_bn, found: parsed.matched[r.id] || 0 })),
    next: blocks.filter((b) => b.day >= today).sort((a, b) => a.day.localeCompare(b.day)).slice(0, 40).map((b) => ({ day: b.day, room: byId.get(b.roomId) || '' })),
  };
}

async function doSync(propertyId: number): Promise<SyncResult> {
  const src = await loadSource(propertyId);
  if (!src || !src.enabled) return { ok: false, summary: 'No sheet connected', error: 'No sheet connected' };
  const rooms = await listRooms(propertyId);
  try {
    if (!rooms.length) throw new Error('Add the rooms first, with the names used in the sheet.');
    const { tab, parsed } = await readSource(src, rooms);
    if (parsed.error) throw new Error(parsed.error);
    // Our own bookings written into the sheet are already counted as 'booking' blocks (or were cancelled).
    const blocks = await storeSheetBlocks(propertyId, parsed);
    const summary = `${parsed.rows} rows read from "${tab}", ${blocks.length} booked room-nights${parsed.unmatched.length ? `, ${parsed.unmatched.length} unknown room names` : ''}`;
    await execute('UPDATE availability_sources SET last_synced_at = NOW(), last_ok_at = NOW(), last_error = NULL, last_summary = ?, grid_map = ? WHERE property_id = ?',
      [summary.slice(0, 255), JSON.stringify({ ...parsed.grid, tab }), propertyId]);
    return { ok: true, summary, unmatched: parsed.unmatched, tab, parsed };
  } catch (e) {
    const msg = ((e as Error).message || 'Sync failed').slice(0, 500);
    await execute('UPDATE availability_sources SET last_synced_at = NOW(), last_error = ? WHERE property_id = ?', [msg, propertyId]).catch(() => {});
    return { ok: false, summary: 'Sync failed', error: msg };
  }
}

/** Sync in the background when the last sync is older than the source's interval. Waits only on the very first sync. */
export async function maybeSync(propertyId: number) {
  const s = await queryOne<{ enabled: number; age: number | null; sync_minutes: number }>(
    'SELECT enabled, sync_minutes, TIMESTAMPDIFF(SECOND, last_synced_at, NOW()) AS age FROM availability_sources WHERE property_id = ?', [propertyId]);
  if (!s || !s.enabled) return;
  if (s.age === null) { await syncProperty(propertyId); return; }
  if (Number(s.age) >= Math.max(1, s.sync_minutes) * 60) void syncProperty(propertyId).catch(() => {});
}

/** Sync every connected property that is due (for a cron job). */
export async function syncDue() {
  const rows = await query<{ property_id: number }>(
    'SELECT property_id FROM availability_sources WHERE enabled = 1 AND (last_synced_at IS NULL OR last_synced_at < NOW() - INTERVAL sync_minutes MINUTE)');
  const out: { property_id: number; ok: boolean; summary: string }[] = [];
  for (const r of rows) { const s = await syncProperty(r.property_id); out.push({ property_id: r.property_id, ok: s.ok, summary: s.error || s.summary }); }
  return out;
}

/* ───────────────────────── Availability ───────────────────────── */

type Counts = Record<number, Record<string, { sheet: number; manual: number; booking: number }>>;

async function takenCounts(roomIds: number[], from: string, to: string, excludeBooking?: number, conn?: PoolConnection): Promise<Counts> {
  if (!roomIds.length) return {};
  const sql = `SELECT rb.room_id, DATE_FORMAT(rb.day, '%Y-%m-%d') AS d, rb.source, COUNT(*) AS n
       FROM room_blocks rb LEFT JOIN bookings b ON b.id = rb.booking_id
      WHERE rb.room_id IN (${roomIds.map(() => '?').join(',')}) AND rb.day BETWEEN ? AND ?
        AND (rb.source <> 'booking' OR ${ACTIVE})${excludeBooking ? ' AND (rb.booking_id IS NULL OR rb.booking_id <> ?)' : ''}
      GROUP BY rb.room_id, rb.day, rb.source`;
  const params: (string | number)[] = [...roomIds, from, to, ...(excludeBooking ? [excludeBooking] : [])];
  const rows = conn ? ((await conn.query(sql, params))[0] as any[]) : await query<any>(sql, params);
  const out: Counts = {};
  for (const r of rows) {
    const day = ((out[r.room_id] ||= {})[r.d] ||= { sheet: 0, manual: 0, booking: 0 });
    day[r.source as 'sheet'] += Number(r.n);
  }
  return out;
}

/** Free units per room per day between `from` and `to` (inclusive). */
export async function availability(propertyId: number, from: string, to: string, opts: { activeOnly?: boolean } = {}) {
  const rooms = await listRooms(propertyId, opts.activeOnly);
  const counts = await takenCounts(rooms.map((r) => r.id), from, to);
  return { rooms, counts };
}

/** Nights in [checkIn, checkOut) on which every unit of the room is taken. */
export async function takenNights(room: Pick<Room, 'id' | 'units'>, checkIn: string, checkOut: string, excludeBooking?: number, conn?: PoolConnection) {
  const nights = nightsOf(checkIn, checkOut);
  if (!nights.length) return [];
  const c = (await takenCounts([room.id], nights[0], nights[nights.length - 1], excludeBooking, conn))[room.id] || {};
  return nights.filter((d) => { const x = c[d]; return x ? x.sheet + x.manual + x.booking >= Math.max(1, room.units) : false; });
}

/* ───────────────────────── Instant booking ───────────────────────── */

export type StayRequest = {
  roomId: number; checkIn: string; checkOut: string; adults: number; children: number; name: string; phone: string; email?: string;
  note?: string; locale: string; ip?: string; userAgent?: string;
};

export function validateStay(checkIn: string, checkOut: string) {
  const today = dhakaToday();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(checkIn) || !/^\d{4}-\d{2}-\d{2}$/.test(checkOut)) throw new HttpError(422, 'formError', { check_in: 'required' });
  if (checkIn < today) throw new HttpError(422, 'formError', { check_in: 'pastDate' });
  const n = nightsOf(checkIn, checkOut).length;
  if (n < 1) throw new HttpError(422, 'formError', { check_out: 'afterCheckIn' });
  if (n > MAX_NIGHTS) throw new HttpError(422, 'formError', { check_out: 'tooLong' });
  if (checkIn > addDays(today, HORIZON_DAYS - MAX_NIGHTS)) throw new HttpError(422, 'formError', { check_in: 'tooFar' });
  return n;
}

/** Room + property for a public booking. Only published properties and active rooms. */
export async function publicRoom(roomId: number) {
  return queryOne<Room & { p_slug: string; p_type: 'resort' | 'houseboat'; p_price: string | null; has_source: number }>(
    `SELECT r.*, p.slug AS p_slug, p.type AS p_type, p.price_from AS p_price, (s.id IS NOT NULL AND s.enabled = 1) AS has_source
       FROM property_rooms r JOIN properties p ON p.id = r.property_id LEFT JOIN availability_sources s ON s.property_id = p.id
      WHERE r.id = ? AND r.is_active = 1 AND p.status = 'published'`, [roomId]);
}
export const roomPrice = (r: { price_per_night: string | null; p_price?: string | null }) => Number(r.price_per_night || r.p_price || 0);

/**
 * Create a booking that holds the room for HOLD_MINUTES while the guest pays.
 * The room row is locked so two guests can never hold the last unit at the same time.
 */
export async function holdStay(d: StayRequest): Promise<{ id: number; invoice_no: string; token: string; total: number; nights: number }> {
  const nights = validateStay(d.checkIn, d.checkOut);
  const room = await publicRoom(d.roomId);
  if (!room) throw new HttpError(404, 'Not found');
  if (room.max_guests && d.adults + d.children > room.max_guests) throw new HttpError(422, 'formError', { adults: 'tooManyGuests' });
  const price = roomPrice(room);
  if (price <= 0) throw new HttpError(409, 'noPrice');
  // Fresh look at the partner sheet first (best effort: a Google outage must not stop bookings that the last sync allows).
  if (room.has_source) await syncProperty(room.property_id).catch(() => null);
  const item = await resolveBookable(`${room.p_type}:${room.p_slug}`, d.locale);
  if (!item) throw new HttpError(404, 'Not found');
  const roomName = (d.locale === 'en' ? room.name_en : room.name_bn) || room.name_bn || room.name_en || '';
  let created: { id: number; invoice_no: string; token: string } | null = null;
  try {
    await transaction(async (conn) => {
      await conn.query('SELECT id FROM property_rooms WHERE id = ? FOR UPDATE', [room.id]);
      const taken = await takenNights(room, d.checkIn, d.checkOut, undefined, conn);
      if (taken.length) throw new HttpError(409, 'roomTaken', { nights: taken });
      created = await createBooking({
        item: { ...item, title: `${item.title} · ${roomName}` }, name: d.name, phone: d.phone, email: d.email,
        check_in: d.checkIn, check_out: d.checkOut, adults: d.adults, children: d.children, rooms: 1,
        customer_note: d.note, locale: d.locale, ip: d.ip, user_agent: d.userAgent, source: 'website',
        unit_price: price, quantity: nights, total: price * nights, price_confirmed: true,
      });
      await conn.query(`UPDATE bookings SET room_id = ?, hold_expires_at = NOW() + INTERVAL ${HOLD_MINUTES} MINUTE WHERE id = ?`, [room.id, created.id]);
      const ns = nightsOf(d.checkIn, d.checkOut);
      await conn.query(`INSERT INTO room_blocks (room_id, day, source, booking_id) VALUES ${ns.map(() => "(?, ?, 'booking', ?)").join(',')}`, ns.flatMap((n) => [room.id, n, created!.id]));
    });
  } catch (e) {
    const c = created as { id: number } | null;
    if (c) await execute("UPDATE bookings SET status = 'cancelled', cancelled_reason = 'Room hold failed' WHERE id = ?", [c.id]).catch(() => {});
    throw e;
  }
  const c = created as unknown as { id: number; invoice_no: string; token: string };
  await addBookingNote(c.id, null, `Website instant booking: ${roomName}, ${nights} night(s). Room held for ${HOLD_MINUTES} minutes for online payment.`).catch(() => {});
  return { ...c, total: price * nights, nights };
}

/**
 * Before the guest is sent to the gateway: look at the sheet again and make sure the room is still free.
 * Extends the hold so the room stays reserved while they pay.
 */
export async function recheckStay(b: Booking) {
  if (!b.room_id || !b.check_in || !b.check_out) return;
  const room = await queryOne<Room & { has_source: number }>(
    'SELECT r.*, (s.id IS NOT NULL AND s.enabled = 1) AS has_source FROM property_rooms r LEFT JOIN availability_sources s ON s.property_id = r.property_id WHERE r.id = ?', [b.room_id]);
  if (!room) return;
  if (room.has_source) await syncProperty(room.property_id).catch(() => null);
  const taken = await takenNights(room, String(b.check_in).slice(0, 10), String(b.check_out).slice(0, 10), b.id);
  if (taken.length) throw new HttpError(409, 'roomTaken', { nights: taken });
  if (b.status === 'pending' && !Number(b.paid_amount)) {
    await execute(`UPDATE bookings SET hold_expires_at = GREATEST(COALESCE(hold_expires_at, NOW()), NOW() + INTERVAL ${HOLD_MINUTES} MINUTE) WHERE id = ?`, [b.id]);
    await ensureBlocks(b.id);
  }
}

/** (Re)create the booking's blocks from its dates. Used after date edits and when a cancelled booking is re-opened. */
export async function ensureBlocks(bookingId: number) {
  const b = await getBooking(bookingId);
  if (!b?.room_id || !b.check_in || !b.check_out) return;
  const ns = nightsOf(String(b.check_in).slice(0, 10), String(b.check_out).slice(0, 10));
  await transaction(async (conn) => {
    await conn.query("DELETE FROM room_blocks WHERE booking_id = ? AND source = 'booking'", [b.id]);
    if (ns.length) await conn.query(`INSERT INTO room_blocks (room_id, day, source, booking_id) VALUES ${ns.map(() => "(?, ?, 'booking', ?)").join(',')}`, ns.flatMap((n) => [b.room_id, n, b.id]));
  });
}

/* ───────────────────────── After payment: confirm + write to the sheet ───────────────────────── */

/**
 * Called whenever a room booking gets money (or is confirmed by staff). Runs once per booking:
 * re-reads the sheet, and if the room is still free confirms the booking and writes it into the sheet.
 * If the partner filled the room meanwhile, the booking is flagged 'conflict' for staff (refund or move).
 */
export async function settleStay(bookingId: number, reason: 'paid' | 'confirmed' | 'retry') {
  const b = await getBooking(bookingId);
  if (!b?.room_id || b.status === 'cancelled') return;
  if (reason === 'paid' && Number(b.paid_amount) <= 0) return;
  const claim = await execute(`UPDATE bookings SET sheet_status = 'pending', sheet_error = NULL WHERE id = ? AND sheet_status IN (${reason === 'retry' ? "'failed','conflict'" : "'none'"})`, [b.id]);
  if (!claim.affectedRows) return;
  try {
    const room = await queryOne<Room>('SELECT * FROM property_rooms WHERE id = ?', [b.room_id]);
    if (!room) throw new Error('The room was deleted');
    const src = await loadSource(room.property_id);
    if (src?.enabled) await syncProperty(room.property_id).catch(() => null);
    const ci = String(b.check_in).slice(0, 10), co = String(b.check_out).slice(0, 10);
    const taken = await takenNights(room, ci, co, b.id);
    if (taken.length) {
      await execute("UPDATE bookings SET sheet_status = 'conflict', sheet_error = ? WHERE id = ?", [`Taken in the partner sheet on ${taken.join(', ')}`, b.id]);
      await addBookingNote(b.id, null, `ROOM CONFLICT: the partner sheet shows ${room.name_en || room.name_bn} booked on ${taken.join(', ')}. Call the resort, then move the guest or refund.`);
      return;
    }
    if (b.status === 'pending') {
      await execute("UPDATE bookings SET status = 'confirmed', confirmed_at = NOW(), hold_expires_at = NULL WHERE id = ? AND status = 'pending'", [b.id]);
      await addBookingNote(b.id, null, 'Auto-confirmed after payment: the room was still free in the partner sheet.');
    } else await execute('UPDATE bookings SET hold_expires_at = NULL WHERE id = ?', [b.id]);
    await writeBack(b.id, room, src);
  } catch (e) {
    await execute("UPDATE bookings SET sheet_status = 'failed', sheet_error = ? WHERE id = ?", [((e as Error).message || 'failed').slice(0, 500), b.id]).catch(() => {});
  }
}

const roomLabel = (r: Room) => (r.sheet_label ? r.sheet_label.split(/[,\n]/)[0].trim() : '') || r.name_en || r.name_bn;

async function writeBack(bookingId: number, room: Room, src: Source | null) {
  const b = (await getBooking(bookingId))!;
  if (!src || !src.enabled || src.write_mode === 'none') {
    await execute("UPDATE bookings SET sheet_status = 'done', sheet_error = ? WHERE id = ?", ['Not written: write-back is off for this property. Tell the resort.', b.id]);
    return;
  }
  if (!(await connectionInfo()).canWrite) {
    await execute("UPDATE bookings SET sheet_status = 'done', sheet_error = ? WHERE id = ?", ['Not written: the sheet is read-only for the website (shared by link). Tell the resort.', b.id]);
    return;
  }
  const ci = String(b.check_in).slice(0, 10), co = String(b.check_out).slice(0, 10);
  const tag = `${b.invoice_no} ${b.name} (website)`;
  if (src.write_mode === 'mark_cell') {
    let grid = gridOf(src);
    if (!grid || grid.layout === 'booking_list' || grid.layout === 'day_blocks') { await syncProperty(room.property_id); grid = gridOf(await loadSource(room.property_id)); }
    if (!grid || grid.layout === 'booking_list' || grid.layout === 'day_blocks' || !grid.tab) throw new Error('Mark-cell write-back needs a date grid sheet (dates in rows or columns).');
    const slots = grid.rooms[String(room.id)] || [];
    if (!slots.length) throw new Error(`"${roomLabel(room)}" was not found in the sheet header.`);
    const cellOf = (day: string, k: number) => {
      const di = (grid as { dates: Record<string, number> }).dates[day];
      if (di === undefined) return null;
      return grid!.layout === 'dates_rows' ? a1(grid!.tab!, di, slots[k]) : a1(grid!.tab!, slots[k], di);
    };
    const nights = nightsOf(ci, co);
    const missing = nights.filter((d) => cellOf(d, 0) === null);
    if (missing.length) throw new Error(`The sheet has no row/column for ${missing.join(', ')}. Add the dates to the sheet, then retry.`);
    const ranges = nights.flatMap((d) => slots.map((_, k) => cellOf(d, k)!));
    const cur = await readCells(src.spreadsheet_id, ranges);
    const writes: { range: string; value: string }[] = [];
    for (let i = 0; i < nights.length; i++) {
      const vals = slots.map((_, k) => cur[i * slots.length + k]);
      if (vals.some((v) => String(v ?? '').includes(b.invoice_no))) continue; // written before
      const k = vals.findIndex((v) => !String(v ?? '').trim());
      if (k < 0) {
        await execute("UPDATE bookings SET sheet_status = 'conflict', sheet_error = ? WHERE id = ?", [`No empty cell for ${nights[i]} in the sheet`, b.id]);
        await addBookingNote(b.id, null, `ROOM CONFLICT while writing to the sheet: every ${roomLabel(room)} cell for ${nights[i]} is filled. Call the resort.`);
        return;
      }
      writes.push({ range: ranges[i * slots.length + k], value: tag });
    }
    await writeCells(src.spreadsheet_id, writes);
  } else {
    await appendBooking(b, room, src, 'Booked');
  }
  await execute("UPDATE bookings SET sheet_status = 'done', sheet_error = NULL WHERE id = ?", [b.id]);
  await addBookingNote(b.id, null, `Written to the partner sheet (${src.write_mode === 'mark_cell' ? 'cells marked' : 'row added'}).`);
}

async function appendBooking(b: Booking, room: Room, src: Source, status: string) {
  const sameSheet = !src.write_spreadsheet_id || src.write_spreadsheet_id === src.spreadsheet_id;
  const target = src.write_spreadsheet_id || src.spreadsheet_id;
  let tab = src.write_sheet_name || (sameSheet ? src.sheet_name : null);
  if (!tab) tab = (await sheetTitles(target))[0];
  if (!tab) throw new Error('The target spreadsheet has no tabs.');
  const ci = String(b.check_in).slice(0, 10), co = String(b.check_out).slice(0, 10);
  const grid = gridOf(src);
  const intoList = sameSheet && (!src.write_sheet_name || src.write_sheet_name === src.sheet_name || src.write_sheet_name === grid?.tab) && grid?.layout === 'booking_list';
  let row: (string | number)[];
  if (intoList && grid?.layout === 'booking_list') {
    // Write into the partner's own booking list, in their columns.
    row = Array(grid.width).fill('');
    const put = (k: keyof typeof grid.cols, v: string | number) => { const c = grid.cols[k]; if (c !== undefined) row[c] = v; };
    put('room', roomLabel(room)); put('check_in', ci); put('check_out', co);
    put('guest', `${b.name} (website)`); put('phone', b.phone || '');
    put('status', status);
    if (grid.cols.note !== undefined) put('note', b.invoice_no);
    else if (grid.cols.guest !== undefined) put('guest', `${b.invoice_no} ${b.name} (website)`);
    else if (grid.cols.status !== undefined) put('status', `${status} ${b.invoice_no}`);
    else row.push(b.invoice_no);
  } else {
    const stamp = new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 16).replace('T', ' ');
    row = [stamp, b.invoice_no, roomLabel(room), ci, co, nightsOf(ci, co).length, b.name, b.phone || '', Number(b.adults || 0), Number(b.children || 0), Number(b.paid_amount || 0), Number(b.total || 0), status];
  }
  if (!INVOICE_RE.test(row.join(' '))) row.push(b.invoice_no);
  await appendRow(target, tab, row);
}

/** Booking cancelled: free the room here and, if it was written to the sheet, undo it there. */
export async function releaseStay(bookingId: number) {
  await execute("DELETE FROM room_blocks WHERE booking_id = ? AND source = 'booking'", [bookingId]);
  const b = await getBooking(bookingId);
  if (!b?.room_id || b.sheet_status !== 'done') return;
  const room = await queryOne<Room>('SELECT * FROM property_rooms WHERE id = ?', [b.room_id]);
  const src = room ? await loadSource(room.property_id) : null;
  if (!room || !src?.enabled || src.write_mode === 'none' || !(await connectionInfo()).canWrite) return;
  try {
    if (src.write_mode === 'mark_cell') {
      const grid = gridOf(src);
      if (!grid || grid.layout === 'booking_list' || grid.layout === 'day_blocks' || !grid.tab) throw new Error('sheet layout changed');
      const slots = grid.rooms[String(room.id)] || [];
      const ranges: string[] = [];
      for (const d of nightsOf(String(b.check_in).slice(0, 10), String(b.check_out).slice(0, 10))) {
        const di = grid.dates[d];
        if (di === undefined) continue;
        for (const s of slots) ranges.push(grid.layout === 'dates_rows' ? a1(grid.tab, di, s) : a1(grid.tab, s, di));
      }
      const cur = await readCells(src.spreadsheet_id, ranges);
      await writeCells(src.spreadsheet_id, ranges.filter((_, i) => String(cur[i] ?? '').includes(b.invoice_no)).map((range) => ({ range, value: '' })));
    } else await appendBooking(b, room, src, 'Cancelled');
    await execute("UPDATE bookings SET sheet_error = 'Cancelled in the sheet' WHERE id = ?", [b.id]);
    await addBookingNote(b.id, null, 'Cancellation written to the partner sheet.');
  } catch (e) {
    await execute('UPDATE bookings SET sheet_error = ? WHERE id = ?', [`Cancel not written to the sheet: ${(e as Error).message}`.slice(0, 500), b.id]).catch(() => {});
    await addBookingNote(b.id, null, `Could not update the partner sheet for this cancellation (${(e as Error).message}). Update it by hand.`).catch(() => {});
  }
}

