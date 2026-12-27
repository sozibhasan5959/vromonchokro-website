import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { query } from '@/lib/db';
import { can, requireUser } from '@/lib/server/auth';
import { listBookables, staffList } from '@/lib/server/bookings';
import { NewBookingForm } from '@/components/admin/NewBookingForm';
import { PageTitle } from '@/components/admin/ui';

export const metadata = { title: 'New booking' };

export default async function NewBookingPage() {
  const me = await requireUser(can.manageBookings);
  const [items, staff, catalog] = await Promise.all([
    listBookables('en', { visa: true }), staffList(),
    query<{ id: number; kind: string; name: string; unit: string | null; price: string }>(
      'SELECT id, kind, COALESCE(name_en, name_bn) AS name, COALESCE(unit_en, unit_bn) AS unit, price FROM service_catalog WHERE is_active = 1 ORDER BY sort_order, id').catch(() => []),
  ]);
  return (
    <>
      <Link href="/erp/bookings" className="mb-4 inline-flex items-center gap-1 text-sm text-ink-500 hover:text-ink-900"><ArrowLeft className="size-4" />All bookings</Link>
      <PageTitle title="New booking" sub="For bookings taken by phone, WhatsApp or at the office. Rooms, services, food and the advance in one place; the invoice is made automatically." />
      <NewBookingForm me={{ id: me.id, name: me.name }} staff={staff} canVerify={can.verifyPayments(me)} canAssign={can.assign(me)}
        options={items.map((i) => ({ key: i.key, label: i.title, type: i.type, price: i.price }))}
        catalog={catalog.map((c) => ({ ...c, price: Number(c.price) }))} />
    </>
  );
}
