import 'server-only';
import { execute, queryOne } from '../db';
import { HttpError } from './api';
import { can, staffWho, type SessionUser } from './auth';
import { addBookingNote, getBooking, type Booking } from './bookings';
import { addRequestNote, getPlan, getRequest, type DreamRequest, type PlanRow } from './dream';

/**
 * Whose work a person may see. Without "See everyone's work" (or a job that needs it) a staff member sees their own
 * bookings, enquiries and dream tours, plus the ones nobody has taken yet. The first one to work on a free one gets it.
 */
type Me = Pick<SessionUser, 'id' | 'role' | 'sections'>;
type Row = Record<string, unknown>;
const me = (u: Me) => { const n = Math.trunc(Number(u.id)); if (!(n > 0)) throw new Error('scope: no user'); return n; };
const same = (id: number, ...v: unknown[]) => v.some((x) => x !== null && x !== undefined && Number(x) === id);
const free = (...v: unknown[]) => v.every((x) => x === null || x === undefined);

/** SQL conditions; the user id is a checked whole number, so they carry no parameters. */
export const bookingScope = (u: Me, a = 'b') => (can.seeAll(u) ? '1 = 1'
  : `(COALESCE(${a}.assigned_to, ${a}.received_by, ${a}.created_by) IS NULL OR ${me(u)} IN (${a}.assigned_to, ${a}.received_by, ${a}.created_by, ${a}.checkout_staff, ${a}.confirmed_by))`);
export const enquiryScope = (u: Me, a = 'e') => (can.seeAll(u) ? '1 = 1' : `(COALESCE(${a}.assigned_to, ${a}.created_by) IS NULL OR ${me(u)} IN (${a}.assigned_to, ${a}.created_by))`);
export const requestScope = (u: Me, a = 'r') => (can.seeAll(u) ? '1 = 1' : `(COALESCE(${a}.assigned_to, ${a}.created_by) IS NULL OR ${me(u)} IN (${a}.assigned_to, ${a}.created_by))`);
export const planScope = (u: Me, a = 'p') => (can.seeAll(u) ? '1 = 1'
  : `(COALESCE(${a}.created_by, ${a}.updated_by) IS NULL OR ${me(u)} IN (${a}.created_by, ${a}.updated_by) OR EXISTS (SELECT 1 FROM tour_requests sr WHERE sr.id = ${a}.request_id AND sr.assigned_to = ${me(u)}))`);

export const seesBooking = (u: Me, b: Row) => can.seeAll(u) || free(b.assigned_to, b.received_by, b.created_by) || same(u.id, b.assigned_to, b.received_by, b.created_by, b.checkout_staff, b.confirmed_by);
export const seesEnquiry = (u: Me, e: Row) => can.seeAll(u) || free(e.assigned_to, e.created_by) || same(u.id, e.assigned_to, e.created_by);
const seesPlan = async (u: Me, p: PlanRow) => can.seeAll(u) || free(p.created_by, (p as unknown as Row).updated_by) || same(u.id, p.created_by, (p as unknown as Row).updated_by)
  || (!!p.request_id && same(u.id, (await getRequest(p.request_id))?.assigned_to));

// Someone else's record answers like one that does not exist.
const gone = () => new HttpError(404, 'Not found');
export async function ownBooking(u: Me, id: number): Promise<Booking> { const b = await getBooking(id); if (!b || !seesBooking(u, b)) throw gone(); return b; }
export async function ownEnquiry<T extends Row = Record<string, any>>(u: Me, id: number): Promise<T> { const e = await queryOne<T>('SELECT * FROM enquiries WHERE id = ?', [id]); if (!e || !seesEnquiry(u, e)) throw gone(); return e; }
export async function ownRequest(u: Me, id: number): Promise<DreamRequest> { const r = await getRequest(id); if (!r || !seesEnquiry(u, r as unknown as Row)) throw gone(); return r; }
export async function ownPlan(u: Me, id: number): Promise<PlanRow> { const p = await getPlan(id); if (!p || !(await seesPlan(u, p))) throw gone(); return p; }

/** The first person who works on a free record gets it, so two people never chase the same guest. */
export async function claim(u: Me & { name: string }, kind: 'booking' | 'enquiry' | 'request', r: Row): Promise<boolean> {
  if (can.seeAll(u)) return false;
  if (!free(r.assigned_to, r.created_by, kind === 'booking' ? r.received_by : null)) return false;
  const table = { booking: 'bookings', enquiry: 'enquiries', request: 'tour_requests' }[kind];
  const res = await execute(`UPDATE ${table} SET assigned_to = ? WHERE id = ? AND assigned_to IS NULL`, [u.id, Number(r.id)]);
  if (!res.affectedRows) return false;
  const note = `Taken by ${u.name}`;
  if (kind === 'booking') await addBookingNote(Number(r.id), u.id, note);
  else if (kind === 'enquiry') await execute('INSERT INTO enquiry_notes (enquiry_id, user_id, note) VALUES (?, ?, ?)', [Number(r.id), u.id, note]);
  else await addRequestNote(Number(r.id), u.id, note);
  return true;
}

/** Staff who pass a check and may see this booking (for notifications). */
export const staffForBooking = (b: Row, check: (u: Me) => boolean) => staffWho((u) => check(u as Me) && seesBooking(u as Me, b));
