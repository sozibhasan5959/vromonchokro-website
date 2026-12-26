import { dayRateOf, pricingOf } from '@/lib/room-pricing';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can } from '@/lib/server/auth';
import { queryOne } from '@/lib/db';
import { availability, staffRoomPrice } from '@/lib/server/availability';
import { nightsOf } from '@/lib/stay-parse';

/** Rooms of a resort / houseboat for the staff booking form, with how many units are free for the chosen dates. */
export function GET(req: Request) {
  return handle(async () => {
    await adminGuard(req, can.manageBookings);
    const u = new URL(req.url);
    const m = /^(resort|houseboat):(.+)$/.exec(u.searchParams.get('item') || '');
    if (!m) throw new HttpError(422, 'Choose a resort or houseboat');
    const p = await queryOne<{ id: number; price_from: string | null }>('SELECT id, price_from FROM properties WHERE slug = ? AND type = ?', [m[2], m[1]]);
    if (!p) throw new HttpError(404, 'Not found');
    const ci = u.searchParams.get('ci') || '', co = u.searchParams.get('co') || '';
    const nights = /^\d{4}-\d{2}-\d{2}$/.test(ci) && /^\d{4}-\d{2}-\d{2}$/.test(co) ? nightsOf(ci, co).slice(0, 60) : [];
    const { rooms, counts } = await availability(p.id, nights[0] || '2000-01-01', nights[nights.length - 1] || '2000-01-01');
    return json({
      property_id: p.id, nights: nights.length,
      rooms: rooms.map((r) => ({
        id: r.id, name: r.name_en || r.name_bn, units: r.units, max_guests: r.max_guests, active: !!r.is_active,
        price: staffRoomPrice({ ...r, p_price: p.price_from }, !!ci && ci === co), day_rate: !!ci && ci === co && !!dayRateOf(r),
        per_person: pricingOf(r).mode === 'person',
        free: nights.length ? Math.min(...nights.map((d) => { const c = counts[r.id]?.[d]; return Math.max(0, r.units - (c ? c.sheet + c.manual + c.booking : 0)); })) : null,
      })),
    });
  });
}
