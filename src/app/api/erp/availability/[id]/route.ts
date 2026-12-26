import { parseRates, SHARE_KINDS } from '@/lib/room-pricing';
import { execute, queryOne } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { parseId, readJson } from '@/lib/server/admin-resource';
import { cleanText } from '@/lib/server/sanitize';
import { dhakaToday } from '@/lib/dates';
import { addDays, nightsOf } from '@/lib/stay-parse';
import { listRooms, readSource, syncProperty } from '@/lib/server/availability';
import { gidFrom, sheetTitles, spreadsheetIdFrom, SheetsError } from '@/lib/server/google-sheets';

const LAYOUTS = ['dates_rows', 'dates_cols', 'booking_list', 'day_blocks'] as const;
const WRITE_MODES = ['none', 'mark_cell', 'append_row'] as const;
const day = (v: unknown, label: string) => {
  const s = String(v || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new HttpError(422, `${label}: pick a date`);
  return s;
};
const num = (v: unknown, min: number, max: number, label: string, allowNull = false) => {
  if (allowNull && (v === '' || v === null || v === undefined)) return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new HttpError(422, `${label} must be between ${min} and ${max}`);
  return n;
};

/** Sheet settings from the form; spreadsheet links are reduced to their id. */
function sourceFrom(b: Record<string, any>) {
  const sid = spreadsheetIdFrom(b.spreadsheet);
  if (!sid) throw new HttpError(422, 'Paste the Google Sheet link (https://docs.google.com/spreadsheets/d/...)');
  const layout = (LAYOUTS as readonly string[]).includes(b.layout) ? b.layout : 'dates_rows';
  const write_mode = (WRITE_MODES as readonly string[]).includes(b.write_mode) ? b.write_mode : 'none';
  const wsid = b.write_spreadsheet ? spreadsheetIdFrom(b.write_spreadsheet) : null;
  if (b.write_spreadsheet && !wsid) throw new HttpError(422, 'The "write to" sheet link is not a Google Sheet link');
  if (write_mode === 'mark_cell' && layout === 'booking_list') throw new HttpError(422, 'Mark-cell needs a date grid. For a booking list, use "add a row".');
  if (layout === 'day_blocks' && (write_mode === 'mark_cell' || (write_mode === 'append_row' && (!wsid || wsid === sid)))) {
    throw new HttpError(422, 'A day-by-day sheet is read only. Choose "Don\'t write", or add rows to a separate sheet the agency owns.');
  }
  // _gid: which tab the pasted link points at (used when the sheet is read by its link).
  // _layout: day_blocks is newer than the database column, which stores it as dates_rows.
  const lc = {
    room: cleanText(b.col_room, 60), check_in: cleanText(b.col_check_in, 60), check_out: cleanText(b.col_check_out, 60), status: cleanText(b.col_status, 60),
    _gid: gidFrom(b.spreadsheet) || '', _layout: layout === 'day_blocks' ? 'day_blocks' : '',
  };
  return {
    enabled: b.enabled === false || b.enabled === 0 ? 0 : 1, spreadsheet_id: sid, sheet_name: layout === 'day_blocks' ? null : cleanText(b.sheet_name, 120) || null,
    layout: (layout === 'day_blocks' ? 'dates_rows' : layout) as Exclude<(typeof LAYOUTS)[number], 'day_blocks'>,
    header_row: num(b.header_row || 1, 1, 50, 'Header row')!, list_columns: JSON.stringify(Object.fromEntries(Object.entries(lc).filter(([, v]) => v))),
    booked_words: cleanText(b.booked_words, 255) || null, free_words: cleanText(b.free_words, 255) || null, write_mode,
    write_spreadsheet_id: wsid, write_sheet_name: cleanText(b.write_sheet_name, 120) || null, sync_minutes: num(b.sync_minutes || 5, 2, 1440, 'Sync interval')!,
  };
}

function roomFrom(b: Record<string, any>) {
  const name_bn = cleanText(b.name_bn, 160);
  const name_en = cleanText(b.name_en, 160);
  if (!name_bn && !name_en) throw new HttpError(422, 'Room name is required');
  return {
    name_bn: name_bn || name_en, name_en: name_en || null, sheet_label: cleanText(b.sheet_label, 160) || null,
    units: num(b.units || 1, 1, 500, 'Units')!, max_guests: num(b.max_guests, 1, 100, 'Max guests', true),
    price_per_night: num(b.price_per_night, 0, 10_000_000, 'Price per night', true), day_price: num(b.day_price, 0, 10_000_000, 'Day trip price', true) || null, note_bn: cleanText(b.note_bn, 255) || null,
    note_en: cleanText(b.note_en, 255) || null, is_active: b.is_active === false || b.is_active === 0 ? 0 : 1, sort_order: num(b.sort_order || 0, -1000, 1000, 'Order')!,
    media_json: roomMedia(b.media), description_bn: longText(b.description_bn), description_en: longText(b.description_en),
    amenities_bn: longText(b.amenities_bn, 2000), amenities_en: longText(b.amenities_en, 2000),
    bed_bn: cleanText(b.bed_bn, 120) || null, bed_en: cleanText(b.bed_en, 120) || null,
    // Where the cabin sits on the boat layout (houseboats): deck name, side of the walkway, row and cabin number.
    deck: cleanText(b.deck, 60) || null, side: ['left', 'right', 'center'].includes(String(b.side)) ? String(b.side) : null,
    row_no: num(b.row_no, 1, 200, 'Row', true), room_no: cleanText(b.room_no, 20) || null,
    badge_bn: cleanText(b.badge_bn, 40) || null, badge_en: cleanText(b.badge_en, 40) || null,
    ...pricingFrom(b),
  };
}

/** Price per person by group size, child prices and the shared-room option. */
function pricingFrom(b: Record<string, any>) {
  const rates = parseRates(b.person_rates);
  const mode = b.pricing_mode === 'person' ? 'person' : 'room';
  if (mode === 'person' && !rates.length) throw new HttpError(422, 'Add at least one price per person (guests in the room and price each).');
  const max = Number(b.max_guests) || 0;
  if (mode === 'person' && max && rates.some((r) => r.g > max)) throw new HttpError(422, `A price is set for more people than the room sleeps (max guests ${max}).`);
  const free = num(b.child_free_age, 0, 17, 'Free up to age', true);
  const reduced = num(b.child_reduced_age, 0, 17, 'Child price up to age', true);
  if (free !== null && reduced !== null && reduced <= free) throw new HttpError(422, '"Child price up to age" must be higher than "Free up to age".');
  const kinds = (Array.isArray(b.share_kinds) ? b.share_kinds : String(b.share_kinds || '').split(',')).map((k: unknown) => String(k).trim()).filter((k: string) => (SHARE_KINDS as string[]).includes(k));
  const share = mode === 'person' && (b.allow_share === true || b.allow_share === '1' || b.allow_share === 1);
  if (share && !max) throw new HttpError(422, 'Set "Max guests" so the website knows how many seats a shared room has.');
  if (share && !kinds.length) throw new HttpError(422, 'Pick at least one group type for the shared room.');
  return {
    pricing_mode: mode, person_rates: rates.length ? JSON.stringify(rates) : null, discount_pct: num(b.discount_pct || 0, 0, 90, 'Discount %')!,
    child_free_age: free, child_reduced_age: reduced, child_price: reduced !== null ? num(b.child_price, 0, 10_000_000, 'Child price', true) : null,
    allow_share: share ? 1 : 0, share_price: num(b.share_price, 0, 10_000_000, 'Shared seat price', true) || null, share_kinds: kinds.length ? kinds.join(',') : null,
  };
}

function longText(v: unknown, max = 4000) {
  const s = String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B-\u001F]/g, '').trim();
  return s ? s.slice(0, max) : null;
}

/** Room photos and videos: site uploads or https links (Cloudinary, YouTube, …), at most 40. */
function roomMedia(v: unknown) {
  if (!Array.isArray(v)) return null;
  const out: { type: 'image' | 'video'; url: string }[] = [];
  for (const m of v.slice(0, 40)) {
    const url = String((m as { url?: unknown })?.url || '').trim().slice(0, 600);
    const type = (m as { type?: unknown })?.type === 'video' ? 'video' : 'image';
    if (!url || !(/^\/(uploads|seed)\//.test(url) || /^https:\/\//.test(url))) continue;
    if (!out.some((x) => x.url === url)) out.push({ type, url });
  }
  return out.length ? JSON.stringify(out) : null;
}

/**
 * One property's availability: rooms, sheet source, manual blocks, sync.
 * POST { action, ... } — view: bookings staff; rooms/blocks/sync: reservations; sheet settings: admins.
 */
export function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const pid = parseId((await params).id);
    const b = await readJson(req);
    const action = String(b.action || '');
    const user = await adminGuard(req, ['source', 'test'].includes(action) ? can.manageSettings : action === 'sync' ? can.manageBookings
      : ['room', 'deleteRoom'].includes(action) ? (r) => can.editBookings(r) || can.manageContent(r) : can.editBookings);
    const prop = await queryOne<{ id: number }>('SELECT id FROM properties WHERE id = ?', [pid]);
    if (!prop) throw new HttpError(404, 'Not found');
    const roomOf = async (v: unknown) => {
      const r = await queryOne<{ id: number }>('SELECT id FROM property_rooms WHERE id = ? AND property_id = ?', [Number(v) || 0, pid]);
      if (!r) throw new HttpError(404, 'Room not found');
      return r.id;
    };
    try {
      switch (action) {
        case 'room': {
          const r = roomFrom(b);
          const cols = Object.keys(r);
          if (b.room_id) {
            const id = await roomOf(b.room_id);
            await execute(`UPDATE property_rooms SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, [...Object.values(r), id]);
          } else await execute(`INSERT INTO property_rooms (property_id, ${cols.join(', ')}) VALUES (?, ${cols.map(() => '?').join(', ')})`, [pid, ...Object.values(r)]);
          await logActivity(user.id, b.room_id ? 'update' : 'create', 'property_room', String(b.room_id || pid));
          return json({ ok: true });
        }
        case 'deleteRoom': {
          const id = await roomOf(b.room_id);
          const used = await queryOne<{ n: number }>(
            `SELECT COUNT(*) AS n FROM bookings b WHERE b.status <> 'cancelled' AND b.check_out >= CURDATE()
               AND (b.room_id = ? OR EXISTS (SELECT 1 FROM booking_rooms br WHERE br.booking_id = b.id AND br.room_id = ?))`, [id, id]);
          if (Number(used?.n)) throw new HttpError(409, 'This room has upcoming bookings. Turn it off (Active: no) instead.');
          await execute('DELETE FROM property_rooms WHERE id = ?', [id]);
          await logActivity(user.id, 'delete', 'property_room', String(id));
          return json({ ok: true });
        }
        case 'block': case 'unblock': {
          const id = await roomOf(b.room_id);
          const from = day(b.from, 'From'); const to = day(b.to || b.from, 'To');
          if (to < from) throw new HttpError(422, '"To" is before "From"');
          const days = nightsOf(from, addDays(to, 1));
          if (days.length > 366) throw new HttpError(422, 'At most one year at a time');
          if (action === 'block') {
            const units = num(b.units || 1, 1, 500, 'Units')!;
            await execute('DELETE FROM room_blocks WHERE room_id = ? AND source = \'manual\' AND day BETWEEN ? AND ?', [id, from, to]);
            const rows = days.flatMap((d) => Array.from({ length: units }, () => d));
            for (let i = 0; i < rows.length; i += 500) {
              const part = rows.slice(i, i + 500);
              await execute(`INSERT INTO room_blocks (room_id, day, source, note, created_by) VALUES ${part.map(() => "(?, ?, 'manual', ?, ?)").join(',')}`,
                part.flatMap((d) => [id, d, cleanText(b.note, 255) || null, user.id]));
            }
          } else await execute("DELETE FROM room_blocks WHERE room_id = ? AND source = 'manual' AND day BETWEEN ? AND ?", [id, from, to]);
          await logActivity(user.id, action, 'room_block', String(id), { from, to });
          return json({ ok: true });
        }
        case 'source': {
          const s = sourceFrom(b);
          const cols = Object.keys(s);
          await execute(
            `INSERT INTO availability_sources (property_id, ${cols.join(', ')}, updated_by) VALUES (?, ${cols.map(() => '?').join(', ')}, ?)
             ON DUPLICATE KEY UPDATE ${cols.map((c) => `${c} = VALUES(${c})`).join(', ')}, updated_by = VALUES(updated_by), last_synced_at = NULL`,
            [pid, ...Object.values(s), user.id]);
          await logActivity(user.id, 'update', 'availability_source', String(pid));
          const r = s.enabled ? await syncProperty(pid) : null;
          return json({ ok: true, sync: r ? { ok: r.ok, summary: r.error || r.summary, unmatched: r.unmatched || [] } : null });
        }
        case 'disconnect': {
          await execute('DELETE FROM availability_sources WHERE property_id = ?', [pid]);
          await execute("DELETE rb FROM room_blocks rb JOIN property_rooms r ON r.id = rb.room_id WHERE r.property_id = ? AND rb.source = 'sheet'", [pid]);
          await logActivity(user.id, 'delete', 'availability_source', String(pid));
          return json({ ok: true });
        }
        case 'test': {
          // Read the sheet with the settings in the form, without saving: shows what would be imported.
          const s = sourceFrom(b);
          const rooms = await listRooms(pid);
          // Not shared with our Google account: the link read below may still work.
          let tabs = b.layout === 'day_blocks' ? [] : await sheetTitles(s.spreadsheet_id).catch(() => [] as string[]);
          if (s.sheet_name && tabs.length && !tabs.includes(s.sheet_name)) throw new HttpError(422, `No tab named "${s.sheet_name}". Tabs: ${tabs.join(', ')}`);
          const { tab, values, parsed, tabs: allTabs } = await readSource(s, rooms);
          if (allTabs) tabs = allTabs;
          const today = dhakaToday();
          const next = parsed.blocks.filter((x) => x.day >= today && x.day <= addDays(today, 13));
          return json({
            ok: !parsed.error, error: parsed.error, tab, tabs, rows: parsed.rows, badDates: parsed.badDates, unmatched: parsed.unmatched,
            booked: parsed.blocks.length, matched: rooms.map((r) => ({ id: r.id, name: r.name_en || r.name_bn, found: parsed.matched[r.id] || 0 })),
            sample: values.slice(0, 6).map((row) => row.slice(0, 8).map((c) => String(c ?? '').slice(0, 30))),
            next: next.slice(0, 30).map((x) => ({ day: x.day, room: rooms.find((r) => r.id === x.roomId)?.name_en || rooms.find((r) => r.id === x.roomId)?.name_bn })),
          });
        }
        case 'sync': {
          const r = await syncProperty(pid);
          return json({ ok: r.ok, summary: r.error || r.summary, unmatched: r.unmatched || [] });
        }
      }
    } catch (e) {
      if (e instanceof SheetsError) throw new HttpError(502, e.message);
      throw e;
    }
    throw new HttpError(400, 'Unknown action');
  });
}
