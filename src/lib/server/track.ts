import 'server-only';
import { query, queryOne } from '../db';
import { lp, type Locale } from '../i18n';
import { getRequest, type DreamRequest } from './dream';
import { listDestinations } from '../repos/content';
import { nightsOf } from '../dream';
import type { TripPlan } from '@/components/site/TripPaper';

/** What a guest sees after typing one number. Names are masked: one number alone could be typed by anybody. */
export type TrackHit = {
  kind: 'booking' | 'plan' | 'enquiry'; ref: string; title: string; name: string; from: string | null; to: string | null; people: number;
  /** Dictionary keys, so every word stays editable. */
  status: string; payment?: string; tone: 'ok' | 'wait' | 'off';
};
export type TrackResult = { hits: TrackHit[]; by: 'phone' | 'id'; plan?: TripPlan; url?: string };

type Raw = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const BN = '০১২৩৪৫৬৭৮৯';
export type TrackId = { kind: 'invoice' | 'plan' | 'enquiry' | 'phone'; value: string };

/** Invoice VC-2612-00012, plan DT-261230-AB3K, enquiry VC-261230-AB3K, or a phone number in any spelling. */
export function readTrackId(input: string): TrackId | null {
  const s = input.replace(/[০-৯]/g, (c) => String(BN.indexOf(c))).toUpperCase().replace(/[–—]/g, '-').replace(/\s+/g, '');
  const m = /^(VC|DT)-?(\d{4})-?(\d{5})$/.exec(s);
  if (m && m[1] === 'VC') return { kind: 'invoice', value: `VC-${m[2]}-${m[3]}` };
  const r = /^(VC|DT)-?(\d{6})-?([A-Z0-9]{4})$/.exec(s);
  if (r) return { kind: r[1] === 'DT' ? 'plan' : 'enquiry', value: `${r[1]}-${r[2]}-${r[3]}` };
  const d = s.replace(/\D/g, '');
  return /^[+\d().-]+$/.test(s) && d.length >= 10 && d.length <= 15 ? { kind: 'phone', value: d.slice(-10) } : null;
}
const tail = (phone: string) => phone.replace(/\D/g, '').slice(-10);
const maskName = (n: string) => n.trim().split(/\s+/).slice(0, 3).map((w) => { const c = [...new Intl.Segmenter('bn', { granularity: 'grapheme' }).segment(w)].map((x) => x.segment); return c.length < 2 ? w : `${c[0]}${'•'.repeat(Math.min(5, c.length - 1))}`; }).join(' ');
const maskRef = (r: string) => r.replace(/[^-]{3}$/, '•••');
const PHONE = (col: string) => `RIGHT(REPLACE(REPLACE(REPLACE(REPLACE(${col}, '-', ''), ' ', ''), '(', ''), ')', ''), 10)`;

const day = (v: unknown) => (v ? String(v).slice(0, 10) : null);
function bookingHit(b: Raw, hide: boolean): TrackHit {
  const waiting = Number(b.awaiting_payment) === 1 && b.status === 'pending';
  const checking = b.payment_status === 'unpaid' && Number(b.checking) > 0;
  return {
    kind: 'booking', ref: hide ? maskRef(b.invoice_no || '') : b.invoice_no || '', title: b.item_title || b.destination || '', name: maskName(b.name), from: day(b.check_in), to: day(b.check_out), people: Number(b.adults) + Number(b.children),
    status: waiting ? 'tk_awaiting' : `st_${b.status}`, payment: checking ? 'ps_verifying' : `ps_${b.payment_status}`, tone: b.status === 'cancelled' ? 'off' : b.status === 'pending' ? 'wait' : 'ok',
  };
}
const planHit = (r: DreamRequest, hide: boolean): TrackHit => ({
  kind: 'plan', ref: hide ? maskRef(r.reference) : r.reference, title: r.stops.map((s) => s.place).join(', '), name: maskName(r.name), from: r.start_date, to: r.start_date ? new Date(Date.parse(r.start_date) + nightsOf(r.stops) * 864e5).toISOString().slice(0, 10) : null, people: r.adults + r.children,
  status: `tk_${r.status}`, tone: r.status === 'closed' ? 'off' : ['accepted', 'booked'].includes(r.status) ? 'ok' : 'wait',
});
const enquiryHit = (e: Raw, hide: boolean): TrackHit => ({
  kind: 'enquiry', ref: hide ? maskRef(e.reference) : e.reference, title: e.item_title || e.destination || '', name: maskName(e.name), from: day(e.travel_date), to: null, people: Number(e.adults) + Number(e.children) + Number(e.infants || 0),
  status: e.status === 'new' ? 'tk_new' : e.status === 'confirmed' ? 'st_confirmed' : e.status === 'cancelled' ? 'st_cancelled' : 'tk_contacted', tone: e.status === 'cancelled' ? 'off' : e.status === 'confirmed' ? 'ok' : 'wait',
});

const BOOKING = `SELECT b.*, (SELECT COUNT(*) FROM booking_payments p WHERE p.booking_id = b.id AND p.status = 'pending') AS checking FROM bookings b`;
const requestBy = async (ref: string) => { const r = await queryOne<{ id: number }>('SELECT id FROM tour_requests WHERE reference = ?', [ref]); return r ? getRequest(r.id) : null; };

/** The guest's own plan again, as they filled it in, for the PDF. */
async function tripPlan(r: DreamRequest): Promise<TripPlan> {
  const places = await listDestinations({});
  const names = r.stops.map((s) => s.place.toLowerCase());
  const cover = places.find((d) => d.cover_image && [d.name_bn, d.name_en].some((n) => n && names.includes(String(n).toLowerCase())))?.cover_image || '';
  return {
    reference: r.reference, name: r.name, region: r.region, stops: r.stops, boarding: r.boarding || '', start: r.start_date || '', flexible: r.flexible, group: r.group_type || '', couples: r.couples || 0, adults: r.adults, children: r.children,
    transport: r.transport, air: r.air_ticket || '', stay: r.stay_class || '', rooms: r.rooms || 0, wish: r.stay_wish || '', meals: r.meals || '', wishes: r.wishes, budget: r.budget || 0, per: r.budget_per, message: r.message || '', made: String(r.created_at).slice(0, 10), cover,
  };
}

/**
 * One value shows where things stand; both values (number + phone) open the whole booking.
 * A plan ID holds a random part, so it opens the plan itself.
 */
export async function track(id: TrackId, second: TrackId | null, locale: Locale): Promise<TrackResult | null> {
  const phone = id.kind === 'phone' ? id.value : second?.kind === 'phone' ? second.value : null;
  const ref = id.kind !== 'phone' ? id : second && second.kind !== 'phone' ? second : null;
  if (ref) {
    if (ref.kind === 'invoice') {
      const b = await queryOne<Raw>(`${BOOKING} WHERE b.invoice_no = ?`, [ref.value]);
      if (!b || (phone && tail(b.phone) !== phone)) return null;
      return { by: 'id', hits: [bookingHit(b, false)], ...(phone ? { url: lp(locale, `/booking/${b.token}`) } : {}) };
    }
    if (ref.kind === 'plan') {
      const r = await requestBy(ref.value);
      return !r || (phone && tail(r.phone) !== phone) ? null : { by: 'id', hits: [planHit(r, false)], plan: await tripPlan(r) };
    }
    const e = await queryOne<Raw>('SELECT * FROM enquiries WHERE reference = ?', [ref.value]);
    return !e || (phone && tail(e.phone) !== phone) ? null : { by: 'id', hits: [enquiryHit(e, false)] };
  }
  const [bookings, plans, enquiries] = await Promise.all([
    query<Raw>(`${BOOKING} WHERE ${PHONE('b.phone')} = ? ORDER BY b.id DESC LIMIT 6`, [phone!]),
    query<{ id: number }>(`SELECT id FROM tour_requests WHERE ${PHONE('phone')} = ? ORDER BY id DESC LIMIT 4`, [phone!]),
    query<Raw>(`SELECT * FROM enquiries WHERE ${PHONE('phone')} = ? AND status <> 'confirmed' ORDER BY id DESC LIMIT 3`, [phone!]),
  ]);
  const reqs = (await Promise.all(plans.map((p) => getRequest(p.id)))).filter((r): r is DreamRequest => !!r);
  const hits = [...bookings.map((b) => bookingHit(b, true)), ...reqs.map((r) => planHit(r, true)), ...enquiries.map((e) => enquiryHit(e, true))];
  return hits.length ? { by: 'phone', hits } : null;
}
