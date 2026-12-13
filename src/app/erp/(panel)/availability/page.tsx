import Link from 'next/link';
import { can, requireUser } from '@/lib/server/auth';
import { query } from '@/lib/db';
import { connectionInfo } from '@/lib/server/google-sheets';
import { GoogleConnection } from '@/components/admin/AvailabilityAdmin';
import { Card, PageTitle } from '@/components/admin/ui';
import { cn } from '@/lib/cn';

export const metadata = { title: 'Room availability' };
export const dynamic = 'force-dynamic';

type Row = {
  id: number; type: string; name_en: string | null; name_bn: string; status: string; rooms: number; units: number | null;
  enabled: number | null; last_ok_at: string | null; last_error: string | null; last_summary: string | null; write_mode: string | null; issues: number;
};

export default async function AvailabilityPage() {
  const me = await requireUser(can.manageBookings);
  const [rows, info] = await Promise.all([
    query<Row>(
      `SELECT p.id, p.type, p.name_en, p.name_bn, p.status,
              (SELECT COUNT(*) FROM property_rooms r WHERE r.property_id = p.id AND r.is_active = 1) AS rooms,
              (SELECT SUM(units) FROM property_rooms r WHERE r.property_id = p.id AND r.is_active = 1) AS units,
              s.enabled, s.last_ok_at, s.last_error, s.last_summary, s.write_mode,
              (SELECT COUNT(*) FROM bookings b JOIN property_rooms r ON r.id = b.room_id WHERE r.property_id = p.id AND b.sheet_status IN ('failed','conflict') AND b.status <> 'cancelled') AS issues
         FROM properties p LEFT JOIN availability_sources s ON s.property_id = p.id
        WHERE p.status <> 'archived' ORDER BY p.type, p.sort_order, p.id`).catch(() => null),
    connectionInfo().catch(() => ({ mode: 'none' as const, email: null, fromEnv: false, canWrite: false, encryption: false })),
  ]);
  return (
    <>
      <PageTitle title="Room availability" sub="Which rooms are free on which day, for every resort and houseboat. Read from each partner's Google Sheet, plus website bookings and days you block here. Guests see the same calendar and can book and pay online." />
      {rows === null ? <p className="mb-4 rounded-lg bg-amber-50 p-4 text-sm text-amber-800">Import database/migrations/010_stay_availability.sql to turn on room availability.</p> : null}
      <div className="grid gap-6 xl:grid-cols-[1fr_26rem]">
        <Card title="Resorts and houseboats">
          <ul className="-mx-5 divide-y divide-ink-100 border-y border-ink-100" data-testid="avail-properties">
            {(rows || []).map((r) => (
              <li key={r.id}>
                <Link href={`/erp/availability/${r.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 hover:bg-sand-50">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-ink-900">{r.name_en || r.name_bn}{r.status !== 'published' ? <span className="ml-2 text-xs font-normal text-ink-500">({r.status})</span> : null}</span>
                    <span className="block text-xs text-ink-500"><span className="capitalize">{r.type}</span> · {Number(r.rooms)} room types, {Number(r.units || 0)} rooms</span>
                  </span>
                  {Number(r.issues) ? <span className="rounded-full bg-ember-600 px-2 py-0.5 text-xs font-bold text-white">{r.issues} need attention</span> : null}
                  <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold', r.enabled === null ? 'bg-sand-200 text-ink-700' : r.last_error ? 'bg-ember-50 text-ember-700' : r.enabled ? 'bg-forest-100 text-forest-800' : 'bg-ink-100 text-ink-500')}>
                    {r.enabled === null ? 'No sheet' : r.last_error ? 'Sync error' : r.enabled ? `Sheet synced${r.write_mode && r.write_mode !== 'none' ? ' + write-back' : ''}` : 'Sheet paused'}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {rows && !rows.length ? <p className="text-sm text-ink-500">Add resorts or houseboats under Travel content first.</p> : null}
        </Card>
        <Card title="Google connection">
          <GoogleConnection info={info} canEdit={can.manageSettings(me.role)} />
        </Card>
      </div>
    </>
  );
}
