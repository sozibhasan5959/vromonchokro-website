import { handle, HttpError, json } from '@/lib/server/api';
import { queryOne } from '@/lib/db';
import { dhakaToday } from '@/lib/dates';
import { addDays } from '@/lib/stay-parse';
import { availability, maybeSync, roomPrice, shareFree } from '@/lib/server/availability';
import { dayRateOf, pricingOf, sharePrice } from '@/lib/room-pricing';
import { rateLimit } from '@/lib/server/rate-limit';
import { clientIp } from '@/lib/server/request';

const lines = (v?: string | null) => String(v || '').split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 40);
function media(raw?: string | null): { type: 'image' | 'video'; url: string }[] {
  try { const v = JSON.parse(raw || '[]'); return Array.isArray(v) ? v.filter((m) => m && typeof m.url === 'string').slice(0, 40) : []; } catch { return []; }
}

/**
 * Public availability of one resort / houseboat: free units per room per day.
 * Only counts are returned, never who booked or the sheet contents.
 */
export function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handle(async () => {
    const rl = rateLimit(`stay:${await clientIp()}`, 120, 10 * 60_000);
    if (!rl.ok) throw new HttpError(429, 'tooMany');
    const slug = (await params).slug;
    const p = await queryOne<{ id: number; price_from: string | null; last_ok_at: string | null; connected: number }>(
      `SELECT p.id, p.price_from, s.last_ok_at, (s.id IS NOT NULL AND s.enabled = 1) AS connected FROM properties p
         LEFT JOIN availability_sources s ON s.property_id = p.id
        WHERE p.slug = ? AND p.status = 'published' AND p.type IN ('resort','houseboat')`, [slug]);
    if (!p) throw new HttpError(404, 'Not found');
    const url = new URL(req.url);
    const today = dhakaToday();
    const m = /^(\d{4})-(\d{2})$/.exec(url.searchParams.get('month') || '');
    let from = m ? `${m[1]}-${m[2]}-01` : `${today.slice(0, 7)}-01`;
    if (from < `${today.slice(0, 7)}-01`) from = `${today.slice(0, 7)}-01`;
    if (from > addDays(today, 370)) throw new HttpError(422, 'tooFar');
    const days = 62; // two months, enough for any stay that starts in the first one
    const to = addDays(from, days - 1);
    await maybeSync(p.id).catch(() => {});
    const { rooms, counts } = await availability(p.id, from, to, { activeOnly: true });
    const list = Array.from({ length: days }, (_, i) => addDays(from, i));
    const seats = await shareFree(rooms, from, to, list, counts);
    return json({
      from, to, today, updated: p.last_ok_at, connected: !!Number(p.connected),
      rooms: rooms.map((r) => ({
        id: r.id, name_bn: r.name_bn, name_en: r.name_en || r.name_bn, note_bn: r.note_bn, note_en: r.note_en || r.note_bn,
        units: r.units, max_guests: r.max_guests,
        deck: r.deck || null, side: r.side || null, row_no: r.row_no ?? null, room_no: r.room_no || null,
        badge_bn: r.badge_bn || null, badge_en: r.badge_en || r.badge_bn || null,
        bed_bn: r.bed_bn || null, bed_en: r.bed_en || r.bed_bn || null,
        description_bn: r.description_bn || null, description_en: r.description_en || r.description_bn || null,
        amenities_bn: lines(r.amenities_bn), amenities_en: lines(r.amenities_en || r.amenities_bn),
        media: media(r.media_json), price: roomPrice({ price_per_night: r.price_per_night, p_price: p.price_from }), day_price: dayRateOf(r),
        pricing: (() => {
          const pr = pricingOf(r);
          return pr.mode === 'person' ? {
            rates: pr.rates, discount: pr.discount, child_free: pr.childFree, child_reduced: pr.childReduced, child_price: pr.childPrice,
            share: pr.share ? { price: sharePrice(pr), kinds: pr.shareKinds, seats: Object.fromEntries(Object.entries(seats[r.id] || {}).map(([k, v]) => [k, v.map((n, i) => (list[i] < today ? 0 : n))])) } : null,
          } : null;
        })(),
        free: list.map((d) => {
          if (d < today) return 0;
          const c = counts[r.id]?.[d];
          return Math.max(0, r.units - (c ? c.sheet + c.manual + c.booking : 0));
        }),
      })),
    });
  });
}
