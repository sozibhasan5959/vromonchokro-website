import 'server-only';
import { execute, query } from '../db';
import type { SheetTab } from '../stay-parse';

/**
 * Optional "Rooms" tab in the partner's sheet: one row per room type with its details and photo links.
 * Lets the resort keep room info (price, guests, bed, amenities, photos) in the same sheet as availability.
 * Only filled cells change the room; photos uploaded in the ERP are never removed.
 */

/** Tabs the availability parser must ignore: our room list and the bookings we write. */
export const ROOMS_TAB = /^\s*(rooms?|room\s*(list|details|info)|রুম(\s*তালিকা)?|রুমের\s*তথ্য)\s*$/i;
export const WRITE_TAB = 'Website bookings';
/** True for our booking tab, and for a room-details tab (not a room-by-date availability grid that happens to be called "Rooms"). */
export const isSpecialTab = (t: SheetTab) => t.title.trim().toLowerCase() === WRITE_TAB.toLowerCase() || !!(ROOMS_TAB.test(t.title) && headerOf(t));

type Col = 'name' | 'name_en' | 'units' | 'day_price' | 'price' | 'guests' | 'bed' | 'photos' | 'video' | 'description' | 'amenities';
/** "Day trip price", "Day rate", "ডে ট্রিপ ভাড়া". */
const DAY_PRICE = /(day[\s-]*(trip|long|rate|price|use)|ডে[\s-]*(ট্রিপ|লং|রেট))/i;
const HEAD: [Col, RegExp][] = [
  ['name_en', /(english|ইংরেজি)/i],
  ['day_price', DAY_PRICE],
  ['photos', /(photo|image|picture|pic|img|ছবি)/i],
  ['video', /(video|ভিডিও)/i],
  ['units', /(unit|ইউনিট|qty|quantity|how many|number of rooms|count|সংখ্যা|কয়টি|কতটি)/i],
  ['price', /(price|rate|tariff|tk|bdt|taka|ভাড়া|দাম|মূল্য|রেট)/i],
  ['guests', /(guest|person|people|pax|capacity|max|অতিথি|জন|লোক)/i],
  ['bed', /(bed|খাট|বেড)/i],
  ['amenities', /(amenit|facilit|feature|সুবিধা)/i],
  ['description', /(descr|detail|about|note|বিবরণ|বর্ণনা)/i],
  ['name', /(room|name|type|রুম|নাম|ধরন)/i],
];

const str = (v: unknown) => String(v ?? '').trim();
const num = (v: unknown) => { const n = Number(str(v).replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/[^\d.]/g, '')); return Number.isFinite(n) && n > 0 ? n : null; };

/** Google Drive share links → a direct image link the website can show. */
export function directImage(u: string): string {
  const m = /drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([\w-]{20,})/.exec(u);
  return m ? `https://lh3.googleusercontent.com/d/${m[1]}=w1600` : u;
}
const links = (v: unknown) => str(v).split(/[\s,;|]+/).map((s) => s.trim()).filter((s) => /^https:\/\/\S+$/.test(s)).map(directImage);

const DATE_HEAD = /(date|day|তারিখ|দিন|check.?in|check.?out)/i;
const looksDate = (v: unknown) => typeof v === 'number' ? v > 30000 && v < 80000 : /^\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}$/.test(str(v));

/** The header row and columns of a room-details table: a room-name column plus at least one detail column, and no dates. */
function headerOf(t: SheetTab): { hi: number; cols: Partial<Record<Col, number>> & { photos_all: number[] } } | null {
  for (let i = 0; i < Math.min(5, t.values.length); i++) {
    const row = t.values[i] || [];
    if (row.some((v) => looksDate(v) || (DATE_HEAD.test(str(v)) && !DAY_PRICE.test(str(v))))) return null;
    const found: Partial<Record<Col, number>> & { photos_all: number[] } = { photos_all: [] };
    row.forEach((v, c) => {
      const h = str(v);
      if (!h) return;
      const k = HEAD.find(([, re]) => re.test(h))?.[0];
      if (!k) return;
      if (k === 'photos') found.photos_all.push(c);
      else if (found[k] === undefined) found[k] = c;
    });
    const details = (['units', 'price', 'guests', 'bed', 'amenities', 'description', 'video'] as Col[]).some((k) => found[k] !== undefined) || found.photos_all.length > 0;
    if (found.name !== undefined && details) return { hi: i, cols: found };
  }
  return null;
}

export function findRoomsTab(tabs: SheetTab[]) {
  return tabs.find((t) => ROOMS_TAB.test(t.title) && headerOf(t));
}

export type RoomsTabResult = { tab: string; updated: string[]; created: string[] };

export async function applyRoomsTab(propertyId: number, tabs: SheetTab[]): Promise<RoomsTabResult | null> {
  const t = findRoomsTab(tabs);
  if (!t) return null;
  const rows = t.values.map((r) => (r || []).map(str));
  const h = headerOf(t)!;
  const hi = h.hi;
  const cols = h.cols;
  const existing = await query<{ id: number; name_bn: string; name_en: string | null; sheet_label: string | null; media_json: string | null }>(
    'SELECT id, name_bn, name_en, sheet_label, media_json FROM property_rooms WHERE property_id = ?', [propertyId]);
  const key = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
  const out: RoomsTabResult = { tab: t.title, updated: [], created: [] };
  const get = (r: string[], k: Col) => (cols[k] !== undefined ? r[cols[k]!] || '' : '');

  for (const r of rows.slice(hi + 1, hi + 81)) {
    const name = get(r, 'name');
    if (!name) continue;
    const nameEn = get(r, 'name_en');
    const room = existing.find((x) => [x.name_bn, x.name_en || '', ...(x.sheet_label || '').split(',')].some((n) => n && (key(n) === key(name) || (nameEn && key(n) === key(nameEn)))));
    const set: Record<string, string | number> = {};
    const units = num(get(r, 'units')); if (units) set.units = Math.min(500, Math.round(units));
    const price = num(get(r, 'price')); if (price) set.price_per_night = price;
    const dayP = num(get(r, 'day_price')); if (dayP) set.day_price = dayP;
    const guests = num(get(r, 'guests')); if (guests) set.max_guests = Math.min(100, Math.round(guests));
    const bed = get(r, 'bed'); if (bed) set[/[a-z]/i.test(bed) ? 'bed_en' : 'bed_bn'] = bed.slice(0, 120);
    const desc = get(r, 'description'); if (desc) set[/[\u0980-\u09ff]/.test(desc) ? 'description_bn' : 'description_en'] = desc.slice(0, 4000);
    const am = get(r, 'amenities');
    if (am) set[/[\u0980-\u09ff]/.test(am) ? 'amenities_bn' : 'amenities_en'] = am.split(/\s*[,\n;|]\s*/).filter(Boolean).join('\n').slice(0, 2000);
    if (nameEn) set.name_en = nameEn.slice(0, 160);
    const photos = (cols.photos_all || []).flatMap((c) => links(r[c]));
    const videos = links(get(r, 'video'));
    if (photos.length || videos.length) {
      let media: { type: 'image' | 'video'; url: string }[] = [];
      try { media = JSON.parse(room?.media_json || '[]'); } catch { /* start empty */ }
      for (const url of photos) if (!media.some((m) => m.url === url)) media.push({ type: 'image', url });
      for (const url of videos) if (!media.some((m) => m.url === url)) media.push({ type: 'video', url });
      set.media_json = JSON.stringify(media.slice(0, 40));
    }
    if (room) {
      const ks = Object.keys(set);
      if (!ks.length) continue;
      await execute(`UPDATE property_rooms SET ${ks.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, [...Object.values(set), room.id]);
      out.updated.push(name);
    } else {
      const ks = ['name_bn', 'sheet_label', ...Object.keys(set)];
      const res = await execute(`INSERT INTO property_rooms (property_id, ${ks.join(', ')}, sort_order) VALUES (?, ${ks.map(() => '?').join(', ')}, ?)`,
        [propertyId, name.slice(0, 160), name.slice(0, 160), ...Object.values(set), existing.length + out.created.length]);
      existing.push({ id: Number((res as { insertId?: number }).insertId || 0), name_bn: name, name_en: nameEn || null, sheet_label: name, media_json: (set.media_json as string) || null });
      out.created.push(name);
    }
  }
  return out;
}
