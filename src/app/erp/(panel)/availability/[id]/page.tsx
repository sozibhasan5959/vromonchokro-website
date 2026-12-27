import { bookingScope } from '@/lib/server/scope';
import { dmy } from '@/lib/dates';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { can, requireUser } from '@/lib/server/auth';
import { query, queryOne } from '@/lib/db';
import { dhakaToday } from '@/lib/dates';
import { addDays } from '@/lib/stay-parse';
import { ACTIVE, listRooms, loadSource } from '@/lib/server/availability';
import { connectionInfo } from '@/lib/server/google-sheets';
import { deckNames } from '@/lib/boat-layout';
import { AvailabilityAdmin, SheetBadge, type DayCell } from '@/components/admin/AvailabilityAdmin';
import { Badge, PageTitle, btn } from '@/components/admin/ui';

export const metadata = { title: 'Room availability' };
export const dynamic = 'force-dynamic';

const shift = (ym: string, n: number) => { const d = new Date(`${ym}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };

export default async function PropertyAvailability({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ m?: string }> }) {
  const me = await requireUser(can.viewAvailability);
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const p = await queryOne<{ id: number; name_en: string | null; name_bn: string; type: string; slug: string; status: string; decks: string | null }>('SELECT id, name_en, name_bn, type, slug, status, decks FROM properties WHERE id = ?', [id]);
  if (!p) notFound();
  const today = dhakaToday();
  const sp = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(sp.m || '') && sp.m! >= shift(today.slice(0, 7), -12) ? sp.m! : today.slice(0, 7);
  const from = `${month}-01`;
  const to = addDays(`${shift(month, 1)}-01`, -1);
  const days: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);

  const [rooms, src, info, blocks, recent] = await Promise.all([
    listRooms(id),
    loadSource(id),
    connectionInfo().catch(() => ({ mode: 'none' as const })),
    query<{ room_id: number; d: string; source: string; n: number; inv: string | null; note: string | null }>(
      `SELECT rb.room_id, DATE_FORMAT(rb.day, '%Y-%m-%d') AS d, rb.source, COUNT(*) AS n,
              GROUP_CONCAT(DISTINCT b.invoice_no SEPARATOR ', ') AS inv, MAX(rb.note) AS note
         FROM room_blocks rb JOIN property_rooms r ON r.id = rb.room_id LEFT JOIN bookings b ON b.id = rb.booking_id
        WHERE r.property_id = ? AND rb.day BETWEEN ? AND ? AND (rb.source <> 'booking' OR ${ACTIVE})
        GROUP BY rb.room_id, rb.day, rb.source`, [id, from, to]),
    query<{ id: number; invoice_no: string; name: string; check_in: string; check_out: string; status: string; payment_status: string; sheet_status: string; sheet_error: string | null; room: string }>(
      `SELECT b.id, b.invoice_no, b.name, b.check_in, b.check_out, b.status, b.payment_status, b.sheet_status, b.sheet_error, COALESCE(r.name_en, r.name_bn) AS room
         FROM bookings b JOIN property_rooms r ON r.id = b.room_id WHERE r.property_id = ? AND ${bookingScope(me)} ORDER BY b.id DESC LIMIT 15`, [id]),
  ]);
  // Shared rooms: each group (slot) takes one unit; its guests are separate bookings.
  const groups = await query<{ room_id: number; room: string; d: string; slot: number; kind: string; seats: number; cap: number | null; inv: string; n: number }>(
    `SELECT s.room_id, COALESCE(r.name_en, r.name_bn) AS room, DATE_FORMAT(s.day, '%Y-%m-%d') AS d, s.slot, s.kind, SUM(s.seats) AS seats, r.max_guests AS cap,
            GROUP_CONCAT(DISTINCT b.invoice_no SEPARATOR ', ') AS inv, COUNT(DISTINCT b.id) AS n
       FROM room_share_seats s JOIN property_rooms r ON r.id = s.room_id JOIN bookings b ON b.id = s.booking_id
      WHERE r.property_id = ? AND s.day BETWEEN ? AND ? AND ${ACTIVE}
      GROUP BY s.room_id, s.day, s.slot, s.kind ORDER BY s.day, r.sort_order, s.slot`, [id, from, to]).catch(() => []);
  const cells: Record<number, DayCell[]> = {};
  for (const r of rooms) cells[r.id] = days.map(() => ({ sheet: 0, manual: 0, booking: 0, inv: [], note: null }));
  for (const b of blocks) {
    const c = cells[b.room_id]?.[days.indexOf(b.d)];
    if (!c) continue;
    c[b.source as 'sheet'] += Number(b.n);
    if (b.inv) c.inv.push(...b.inv.split(', '));
    if (b.note) c.note = b.note;
  }
  for (const g of groups) {
    const c = cells[g.room_id]?.[days.indexOf(g.d)];
    if (!c) continue;
    c.booking += 1;
    c.inv.push(...g.inv.split(', '));
  }
  const { grid_map: _g, ...source } = src || ({} as Record<string, unknown>);
  void _g;

  return (
    <>
      <PageTitle title={p.name_en || p.name_bn} sub={<span><span className="capitalize">{p.type}</span> · room availability{p.status !== 'published' ? ` · ${p.status} (not on the website)` : ''}</span>}
        actions={<><Link className={btn.secondary} href="/erp/availability">All properties</Link><Link className={btn.primary} href={`/erp/rooms/${p.id}`}>Rooms &amp; photos</Link><a className={btn.secondary} href={`/${p.type === 'houseboat' ? 'houseboats' : 'resorts'}/${p.slug}#availability`} target="_blank" rel="noreferrer">View on website</a></>} />
      <AvailabilityAdmin property={{ id: p.id, name: p.name_en || p.name_bn, type: p.type, slug: p.slug }} rooms={rooms} decks={p.type === 'houseboat' ? deckNames(p.decks) : null} source={src ? (source as never) : null}
        days={days} today={today} cells={cells} month={month} prev={month > shift(today.slice(0, 7), -12) ? shift(month, -1) : null} next={shift(month, 1)}
        canEdit={can.editBookings(me)} canSettings={can.manageSettings(me)} google={info.mode} />
      {groups.length ? (
        <section className="mt-6 rounded-xl border border-ink-100 bg-white p-5">
          <h2 className="mb-1 text-sm font-semibold uppercase tracking-wide text-ink-500">Shared room groups this month</h2>
          <p className="mb-3 text-sm text-ink-600">Single guests and small parties who joined a shared room. Each group uses one room; tell the boat which guests share it.</p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-testid="share-groups">
              <thead className="text-left text-xs text-ink-500"><tr><th className="py-2 pr-3">Night</th><th className="pr-3">Room</th><th className="pr-3">Group</th><th className="pr-3">Type</th><th className="pr-3">Beds filled</th><th>Bookings</th></tr></thead>
              <tbody className="divide-y divide-ink-100">
                {groups.map((g) => (
                  <tr key={`${g.room_id}-${g.d}-${g.slot}`}>
                    <td className="whitespace-nowrap py-2 pr-3">{g.d.slice(8, 10)}/{g.d.slice(5, 7)}</td><td className="pr-3">{g.room}</td><td className="pr-3">#{g.slot}</td>
                    <td className="pr-3">{({ male: 'Men only', female: 'Women only', mixed: 'Family / mixed' } as Record<string, string>)[g.kind] || g.kind}</td>
                    <td className="pr-3"><b>{Number(g.seats)}</b>{g.cap ? ` / ${g.cap}` : ''}</td><td className="font-mono text-xs">{g.inv}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
      {recent.length ? (
        <section className="mt-6 rounded-xl border border-ink-100 bg-white p-5">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-500">Website room bookings</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-testid="room-bookings">
              <thead className="text-left text-xs text-ink-500"><tr><th className="py-2 pr-3">Invoice</th><th className="pr-3">Guest</th><th className="pr-3">Room</th><th className="pr-3">Stay</th><th className="pr-3">Booking</th><th className="pr-3">Payment</th><th>Partner sheet</th></tr></thead>
              <tbody className="divide-y divide-ink-100">
                {recent.map((b) => (
                  <tr key={b.id}>
                    <td className="py-2 pr-3"><Link className="font-mono font-semibold text-forest-800 underline" href={`/erp/bookings/${b.id}`}>{b.invoice_no}</Link></td>
                    <td className="pr-3">{b.name}</td><td className="pr-3">{b.room}</td><td className="whitespace-nowrap pr-3">{dmy(b.check_in).slice(0, 5)}{b.check_out === b.check_in ? ' (day trip)' : ` → ${dmy(b.check_out).slice(0, 5)}`}</td>
                    <td className="pr-3"><Badge value={b.status} /></td><td className="pr-3"><Badge value={b.payment_status} /></td>
                    <td title={b.sheet_error || ''}><SheetBadge s={b.sheet_status} note={b.sheet_error} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </>
  );
}

