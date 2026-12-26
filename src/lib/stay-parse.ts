/**
 * Reads a partner's availability sheet into "room X is taken on day D" blocks.
 * Pure functions (no database, no network) so they can be unit-tested.
 *
 * Supported layouts:
 *  - dates_rows:   one row per date, one column per room (header row holds the room names)
 *  - dates_cols:   one column per date (header row holds the dates), one row per room
 *  - booking_list: one row per booking with room, check-in, check-out (and optional status) columns
 *  - day_blocks:   a block of rows per day: the date on the block's first row, one row per room, a status column
 *                  ("Booked" / "Available"); usually one tab per month ("December-26"), all tabs are read
 */

export type Layout = 'dates_rows' | 'dates_cols' | 'booking_list' | 'day_blocks';
export type Cell = string | number | boolean | null | undefined;
export type RoomLabel = { id: number; name_bn: string; name_en: string | null; sheet_label: string | null };
/** `_gid`: the tab a pasted link points at. `_layout`: layouts newer than the database column (stored there as dates_rows). */
export type ListColumns = { room?: string; check_in?: string; check_out?: string; status?: string; _gid?: string; _layout?: 'day_blocks'; _rooms_tab?: string };
export type ParseConfig = {
  layout: Layout; header_row: number; list_columns?: ListColumns | null;
  booked_words?: string | null; free_words?: string | null;
};
/** Where things sit in the sheet, so a booking can be written back into the right cells. */
export type GridMap =
  | { layout: 'dates_rows' | 'dates_cols'; dates: Record<string, number>; rooms: Record<string, number[]> }
  | { layout: 'booking_list'; header: number; width: number; cols: Partial<Record<'room' | 'check_in' | 'check_out' | 'status' | 'guest' | 'phone' | 'note', number>> }
  | { layout: 'day_blocks'; tabs: string[] };
export type SheetBlock = { roomId: number; day: string; invoice: string | null };
export type ParseResult = {
  blocks: SheetBlock[]; unmatched: string[]; matched: Record<number, number>; rows: number; badDates: number;
  grid: GridMap | null; error: string | null;
};

export const DEFAULT_FREE_WORDS = ['available', 'free', 'vacant', 'open', 'empty', 'ফাঁকা', 'খালি', 'available ✓', '-', '–', '0', 'no'];
export const INVOICE_RE = /VC-\d{4}-\d{5}/;

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
const toAsciiDigits = (s: string) => s.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
export const norm = (v: unknown) => toAsciiDigits(String(v ?? '')).toLowerCase().replace(/\s+/g, ' ').trim();
const words = (s?: string | null) => String(s || '').split(/[,\n]/).map(norm).filter(Boolean);

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
  january: 1, february: 2, march: 3, april: 4, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
  জানুয়ারি: 1, ফেব্রুয়ারি: 2, মার্চ: 3, এপ্রিল: 4, মে: 5, জুন: 6, জুলাই: 7, আগস্ট: 8, সেপ্টেম্বর: 9, অক্টোবর: 10, নভেম্বর: 11, ডিসেম্বর: 12,
};

const pad = (n: number) => String(n).padStart(2, '0');
function ymd(y: number, m: number, d: number): string | null {
  if (y < 100) y += 2000;
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCMonth() === m - 1 ? `${y}-${pad(m)}-${pad(d)}` : null;
}

/** A sheet cell → 'YYYY-MM-DD'. Real date cells arrive as serial numbers; typed dates are read day-first (13/12/2026)
 * unless `order` says the sheet writes month first (12/13/2026, a US-locale sheet). */
export function parseDate(v: Cell, order: 'dmy' | 'mdy' = 'dmy'): string | null {
  if (typeof v === 'number') {
    if (v < 36000 || v > 80000) return null; // 1998..2119
    const dt = new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86400000);
    return dt.toISOString().slice(0, 10);
  }
  if (typeof v !== 'string') return null;
  const s = toAsciiDigits(v).trim().toLowerCase().replace(/(\d)(st|nd|rd|th)\b/g, '$1').replace(/,/g, ' ').replace(/\s+/g, ' ');
  if (!s) return null;
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return ymd(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/);
  if (m) return order === 'mdy' ? ymd(+m[3], +m[1], +m[2]) : ymd(+m[3], +m[2], +m[1]);
  m = s.match(/^(?:[a-z]+ )?(\d{1,2})[ -]([a-zঀ-৿]+)[ -](\d{2,4})\b/);
  if (m && MONTHS[m[2]] !== undefined) return ymd(+m[3], MONTHS[m[2]], +m[1]);
  m = s.match(/^(?:[a-z]+ )?([a-z]+) (\d{1,2}) (\d{4})\b/);
  if (m && MONTHS[m[1]] !== undefined) return ymd(+m[3], MONTHS[m[1]], +m[2]);
  return null;
}

/** Does this sheet write 12/13/2026 (month first) or 13/12/2026? Decided by any number above 12. Default day first. */
export function dateOrder(values: Cell[][]): 'dmy' | 'mdy' {
  let dmy = 0, mdy = 0, seen = 0;
  for (const row of values) for (const c of row || []) {
    if (typeof c !== 'string') continue;
    const m = toAsciiDigits(c).trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}/);
    if (!m) continue;
    if (+m[1] > 12) dmy++; else if (+m[2] > 12) mdy++;
    if (++seen > 2000) break;
  }
  return mdy > 0 && dmy === 0 ? 'mdy' : 'dmy';
}

export function addDays(day: string, n: number) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** Nights of a stay: check-in .. the day before check-out. A day-long trip (same day in and out) uses that one day. */
export function nightsOf(checkIn: string, checkOut: string): string[] {
  if (checkIn && checkIn === checkOut) return [checkIn];
  const out: string[] = [];
  for (let d = checkIn; d < checkOut && out.length < 400; d = addDays(d, 1)) out.push(d);
  return out;
}

/** Is this cell "taken"? Empty and free words are free; with booked words set, only those count. */
export function cellBooked(v: Cell, cfg: Pick<ParseConfig, 'booked_words' | 'free_words'>): boolean {
  if (v === null || v === undefined) return false;
  if (typeof v === 'boolean') return v;
  const t = norm(v);
  if (!t) return false;
  const free = words(cfg.free_words);
  if ((free.length ? free : DEFAULT_FREE_WORDS).includes(t)) return false;
  const booked = words(cfg.booked_words);
  if (booked.length) return booked.some((w) => t.includes(w)) || INVOICE_RE.test(String(v));
  return true;
}

/** Label → room id. A room's sheet label may list several names ("Deluxe 1, Deluxe 2") for several units. */
function roomMatcher(rooms: RoomLabel[]) {
  const exact = new Map<string, number>();
  for (const r of rooms) {
    const labels = r.sheet_label ? words(r.sheet_label) : [];
    for (const l of [...labels, norm(r.name_en), norm(r.name_bn)]) if (l && !exact.has(l)) exact.set(l, r.id);
  }
  return (label: Cell): number | null => {
    const t = norm(label);
    if (!t) return null;
    if (exact.has(t)) return exact.get(t)!;
    // "Deluxe 2", "Deluxe-3", "Deluxe #1" → "deluxe"
    const base = t.replace(/[\s#\-_.]*\d+$/, '').trim();
    return base && exact.has(base) ? exact.get(base)! : null;
  };
}

const ALIASES: Record<'room' | 'check_in' | 'check_out' | 'status' | 'guest' | 'phone' | 'note', string[]> = {
  room: ['room', 'room name', 'room no', 'room type', 'cabin', 'unit', 'রুম', 'কেবিন', 'রুম নং', 'কক্ষ'],
  check_in: ['check in', 'check-in', 'checkin', 'from', 'arrival', 'start', 'চেক ইন', 'চেক-ইন', 'আগমন', 'শুরু'],
  check_out: ['check out', 'check-out', 'checkout', 'to', 'departure', 'end', 'চেক আউট', 'চেক-আউট', 'প্রস্থান', 'শেষ'],
  status: ['status', 'state', 'booking status', 'অবস্থা', 'স্ট্যাটাস'],
  guest: ['guest', 'name', 'guest name', 'customer', 'অতিথি', 'নাম'],
  phone: ['phone', 'mobile', 'contact', 'ফোন', 'মোবাইল'],
  note: ['note', 'notes', 'remarks', 'comment', 'invoice', 'ref', 'নোট', 'মন্তব্য'],
};

function findCol(header: Cell[], wanted: string | undefined, aliases: string[]): number {
  const h = header.map(norm);
  if (wanted) { const i = h.indexOf(norm(wanted)); if (i >= 0) return i; }
  for (const a of aliases) { const i = h.indexOf(a); if (i >= 0) return i; }
  return -1;
}

/**
 * Parse a sheet. `from`/`to` (YYYY-MM-DD, inclusive) limit which days are kept.
 * Blocks carrying one of our invoice numbers are returned with `invoice` set; the caller decides whether
 * they are our own (already counted) bookings.
 */
export function parseSheet(values: Cell[][], cfg: ParseConfig, rooms: RoomLabel[], from: string, to: string): ParseResult {
  const res: ParseResult = { blocks: [], unmatched: [], matched: {}, rows: 0, badDates: 0, grid: null, error: null };
  const match = roomMatcher(rooms);
  const order = dateOrder(values);
  const pd = (v: Cell) => parseDate(v, order);
  const h = Math.max(0, (cfg.header_row || 1) - 1);
  const header = values[h] || [];
  const unmatched = new Set<string>();
  const inRange = (d: string | null): d is string => !!d && d >= from && d <= to;
  const push = (roomId: number, day: string, v: Cell) => {
    res.blocks.push({ roomId, day, invoice: String(v ?? '').match(INVOICE_RE)?.[0] ?? null });
  };
  const seen = (id: number) => { res.matched[id] = (res.matched[id] || 0) + 1; };

  if (cfg.layout === 'dates_rows') {
    // The date column: whichever of the first three columns holds the most dates.
    let dateCol = 0, best = -1;
    for (let c = 0; c < 3; c++) {
      const n = values.slice(h + 1, h + 40).filter((r) => pd(r?.[c]) !== null).length;
      if (n > best) { best = n; dateCol = c; }
    }
    if (best <= 0) { res.error = 'No dates found in the first columns below the header row.'; return res; }
    const roomCols: Record<string, number[]> = {};
    header.forEach((label, c) => {
      if (c === dateCol || !norm(label)) return;
      const id = match(label);
      if (id === null) { unmatched.add(String(label).trim()); return; }
      (roomCols[id] ||= []).push(c); seen(id);
    });
    const dates: Record<string, number> = {};
    for (let r = h + 1; r < values.length; r++) {
      const day = pd(values[r]?.[dateCol]);
      if (!day) { if (values[r]?.some((x) => norm(x))) res.badDates++; continue; }
      res.rows++;
      if (!inRange(day)) continue;
      dates[day] = r;
      for (const [id, cols] of Object.entries(roomCols)) for (const c of cols) if (cellBooked(values[r]?.[c], cfg)) push(+id, day, values[r][c]);
    }
    res.grid = { layout: 'dates_rows', dates, rooms: roomCols };
  } else if (cfg.layout === 'dates_cols') {
    const dateCols: [number, string][] = [];
    header.forEach((v, c) => { const d = pd(v); if (d) dateCols.push([c, d]); });
    if (!dateCols.length) { res.error = 'No dates found in the header row.'; return res; }
    const firstDateCol = dateCols[0][0];
    const roomRows: Record<string, number[]> = {};
    const dates: Record<string, number> = {};
    for (const [c, d] of dateCols) if (inRange(d)) dates[d] = c;
    for (let r = h + 1; r < values.length; r++) {
      const row = values[r] || [];
      // Room label: the last non-empty cell before the first date column.
      let label: Cell = null;
      for (let c = 0; c < firstDateCol; c++) if (norm(row[c])) label = row[c];
      if (!norm(label)) continue;
      res.rows++;
      const id = match(label);
      if (id === null) { unmatched.add(String(label).trim()); continue; }
      (roomRows[id] ||= []).push(r); seen(id);
      for (const [c, d] of dateCols) if (inRange(d) && cellBooked(row[c], cfg)) push(id, d, row[c]);
    }
    res.grid = { layout: 'dates_cols', dates, rooms: roomRows };
  } else {
    const lc = cfg.list_columns || {};
    const cols = {
      room: findCol(header, lc.room, ALIASES.room), check_in: findCol(header, lc.check_in, ALIASES.check_in),
      check_out: findCol(header, lc.check_out, ALIASES.check_out), status: findCol(header, lc.status, ALIASES.status),
      guest: findCol(header, undefined, ALIASES.guest), phone: findCol(header, undefined, ALIASES.phone), note: findCol(header, undefined, ALIASES.note),
    };
    const missing = (['room', 'check_in'] as const).filter((k) => cols[k] < 0);
    if (missing.length) { res.error = `Could not find the ${missing.join(' and ').replace('_', '-')} column in the header row. Type the header names in the column fields.`; return res; }
    const free = words(cfg.free_words);
    const cancelWords = ['cancel', 'cancelled', 'canceled', 'বাতিল', ...free];
    const booked = words(cfg.booked_words);
    for (let r = h + 1; r < values.length; r++) {
      const row = values[r] || [];
      if (!row.some((x) => norm(x))) continue;
      const ci = pd(row[cols.check_in]);
      if (!ci) { res.badDates++; continue; }
      res.rows++;
      const id = match(row[cols.room]);
      if (id === null) { if (norm(row[cols.room])) unmatched.add(String(row[cols.room]).trim()); continue; }
      seen(id);
      if (cols.status >= 0) {
        const st = norm(row[cols.status]);
        if (st && cancelWords.some((w) => st.includes(w))) continue;
        if (booked.length && !booked.some((w) => st.includes(w))) continue;
      }
      let co = cols.check_out >= 0 ? pd(row[cols.check_out]) : null;
      if (!co || co <= ci) co = addDays(ci, 1);
      const inv = row.map((x) => String(x ?? '')).join(' ');
      for (const d of nightsOf(ci, co)) if (inRange(d)) push(id, d, inv);
    }
    const g: Extract<GridMap, { layout: 'booking_list' }>['cols'] = {};
    for (const [k, v] of Object.entries(cols)) if (v >= 0) g[k as keyof typeof g] = v;
    res.grid = { layout: 'booking_list', header: h, width: Math.max(header.length, 1), cols: g };
  }
  res.unmatched = [...unmatched].slice(0, 40);
  return res;
}

/* ───────────── day blocks (one block of rows per day, one tab per month) ───────────── */

export type SheetTab = { title: string; values: Cell[][] };

/** "December-26", "January 27", "Dec 2026", "ডিসেম্বর ২০২৬" → the month that tab holds. */
export function tabMonth(title: string): { y: number; m: number } | null {
  const s = norm(title).replace(/[-_.,/'’]+/g, ' ');
  for (const m of s.matchAll(/([a-zঀ-৿]+) ?(\d{4}|\d{2})(?!\d)/g)) {
    const mon = MONTHS[m[1]];
    if (mon !== undefined) { const y = +m[2] < 100 ? 2000 + +m[2] : +m[2]; if (y >= 2000 && y <= 2100) return { y, m: mon }; }
  }
  return null;
}

const DB_ALIASES = {
  date: ['তারিখ', 'date', 'day', 'দিন'],
  room: ['কেবিন', 'রুম', 'কক্ষ', 'room', 'cabin', 'unit'],
  status: ['status', 'booking', 'available', 'অবস্থা', 'বুকিং', 'স্ট্যাটাস'],
};
const hasAny = (v: Cell, list: string[]) => { const t = norm(v); return !!t && list.some((a) => t.includes(a)); };

/**
 * Day blocks. Each tab: header rows ("তারিখ | কেবিনের নাম | Booking Available | ...") may repeat before every day.
 * A tab named after a month fixes the month and year (the cell gives only the day: "December \n1", or a date cell
 * whose year was typed wrong); otherwise the date cell must be a full date or "December 1" (year guessed from `from`).
 */
export function parseDayBlocks(tabs: SheetTab[], cfg: ParseConfig, rooms: RoomLabel[], from: string, to: string): ParseResult {
  const res: ParseResult = { blocks: [], unmatched: [], matched: {}, rows: 0, badDates: 0, grid: null, error: null };
  const match = roomMatcher(rooms);
  const lc = cfg.list_columns || {};
  const unmatched = new Set<string>();
  const done = new Set<string>();
  const used: string[] = [];
  const fromYear = +from.slice(0, 4);
  const dayOf = (v: Cell, ctx: { y: number; m: number } | null): string | null => {
    if (v === null || v === undefined || norm(v) === '') return null;
    if (ctx) {
      let d: number | null = null;
      const full = parseDate(v);
      if (full) d = +full.slice(8, 10);
      else if (typeof v === 'number' && v >= 1 && v <= 31) d = Math.floor(v);
      else if (typeof v === 'string') { const nums = toAsciiDigits(v).match(/\d{1,2}(?!\d)/g); if (nums) d = +nums[nums.length - 1]; }
      return d ? ymd(ctx.y, ctx.m, d) : null;
    }
    const full = parseDate(v);
    if (full) return full;
    const t = norm(v);
    const m = t.match(/([a-zঀ-৿]+) ?(\d{1,2})(?!\d)/) || t.match(/(\d{1,2}) ?([a-zঀ-৿]+)/);
    if (!m) return null;
    const [mon, d] = MONTHS[m[1]] !== undefined ? [MONTHS[m[1]], +m[2]] : [MONTHS[m[2]], +m[1]];
    if (mon === undefined) return null;
    let day = ymd(fromYear, mon, d);
    if (day && day < addDays(from, -60)) day = ymd(fromYear + 1, mon, d);
    return day;
  };

  for (const tab of tabs) {
    const ctx = tabMonth(tab.title);
    let cols: { date: number; room: number; status: number } | null = null;
    let cur: string | null = null;
    let tabRows = 0;
    for (const row of tab.values) {
      if (!row || !row.some((x) => norm(x))) continue;
      const di = row.findIndex((c) => (lc.check_in ? norm(c) === norm(lc.check_in) : hasAny(c, DB_ALIASES.date)));
      const ri = row.findIndex((c) => (lc.room ? norm(c) === norm(lc.room) : hasAny(c, DB_ALIASES.room)));
      if (di >= 0 && ri >= 0 && di !== ri) {
        const si = row.findIndex((c, i) => i !== di && i !== ri && (lc.status ? norm(c) === norm(lc.status) : hasAny(c, DB_ALIASES.status)));
        cols = si >= 0 ? { date: di, room: ri, status: si } : null;
        continue;
      }
      if (!cols) continue;
      if (norm(row[cols.date])) {
        cur = dayOf(row[cols.date], ctx);
        if (!cur) res.badDates++;
      }
      const label = row[cols.room];
      if (!norm(label) || !cur) continue;
      res.rows++; tabRows++;
      const id = match(label);
      if (id === null) { unmatched.add(String(label).trim()); continue; }
      res.matched[id] = (res.matched[id] || 0) + 1;
      const key = `${id}|${cur}|${norm(label)}`;
      if (done.has(key)) continue;
      done.add(key);
      if (cur < from || cur > to) continue;
      const inv = row.map((x) => String(x ?? '')).join(' ').match(INVOICE_RE)?.[0] ?? null;
      if (cellBooked(row[cols.status], cfg) || inv) res.blocks.push({ roomId: id, day: cur, invoice: inv });
    }
    if (tabRows) used.push(tab.title);
  }
  if (!used.length) res.error = 'No day blocks found. Each tab needs a header row with a date column (তারিখ / Date), a room column (কেবিন / Room) and a status column (Booking / Status).';
  res.unmatched = [...unmatched].slice(0, 40);
  res.grid = { layout: 'day_blocks', tabs: used };
  return res;
}

/* ───────────── automatic: find the layout without asking anyone ───────────── */

export type Detected = { layout: Layout; header_row: number; sheet_name: string | null; parsed: ParseResult };

/**
 * Try every layout (and header rows 1-10, every tab) and keep the reading that matches the most rooms,
 * then the most rows. The day-by-day layout wins when it reads anything: its headers are specific.
 * With no rooms yet, the reading with the most room-like names wins (those names become the rooms).
 */
const COLUMN_WORDS = new Set([...Object.values(ALIASES).flat(), 'date', 'তারিখ', 'total', 'price', 'amount', 'advance', 'due', 'paid', 'bill', 'guests', 'pax', 'agency', 'remarks', 'night', 'nights', 'day', 'month', 'year', 'sl', 'no', 'serial', 'booked by']);
/** Header words such as "Check-out" or "Phone" are columns, not rooms. */
export const roomLikeNames = (names: string[]) => names.filter((n) => { const t = norm(n); return t.length > 0 && t.length <= 60 && !COLUMN_WORDS.has(t) && parseDate(n) === null && !/^\d+([.,]\d+)?$/.test(t); });

export function autoParse(tabs: SheetTab[], words: Pick<ParseConfig, 'booked_words' | 'free_words'>, rooms: RoomLabel[], from: string, to: string): Detected | { error: string } {
  const named = (p: ParseResult) => roomLikeNames(p.unmatched).length;
  const score = (p: ParseResult) => (rooms.length ? Object.keys(p.matched).length : Math.min(named(p), 40)) * 1e6 + (named(p) < p.unmatched.length ? -1000 : 0) + p.rows;
  const blocks = parseDayBlocks(tabs, { layout: 'day_blocks', header_row: 1, ...words }, rooms, from, to);
  if (!blocks.error && blocks.rows > 0 && score(blocks) >= 1e6) return { layout: 'day_blocks', header_row: 1, sheet_name: null, parsed: blocks };
  let best: Detected | null = null;
  for (const tab of tabs.filter((t) => t.values.some((r) => r?.some((c) => norm(c)))).slice(0, 12)) {
    for (const layout of ['booking_list', 'dates_rows', 'dates_cols'] as const) {
      for (let h = 1; h <= Math.min(10, tab.values.length); h++) {
        const p = parseSheet(tab.values, { layout, header_row: h, ...words }, rooms, from, to);
        if (p.error || !p.rows || score(p) < 1e6) continue;
        if (!best || score(p) > score(best.parsed)) best = { layout, header_row: h, sheet_name: tab.title, parsed: p };
      }
    }
  }
  return best || { error: 'Could not find rooms and dates in this sheet. It needs room names and dates (a date column, a date row, or a booking list with Room and Check-in).' };
}
