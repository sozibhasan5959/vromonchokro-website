import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { can, requireUser } from '@/lib/server/auth';
import { listBookables, staffList } from '@/lib/server/bookings';
import { NewBookingForm } from '@/components/admin/BookingAdmin';
import { Card, PageTitle } from '@/components/admin/ui';

export const metadata = { title: 'New booking' };

export default async function NewBookingPage() {
  const me = await requireUser(can.manageBookings);
  const [items, staff] = await Promise.all([listBookables('en'), staffList()]);
  const group: Record<string, string> = { tour: 'Tour packages', event: 'Events', resort: 'Resorts', houseboat: 'Houseboats' };
  return (
    <>
      <Link href="/erp/bookings" className="mb-4 inline-flex items-center gap-1 text-sm text-ink-500 hover:text-ink-900"><ArrowLeft className="size-4" />All bookings</Link>
      <PageTitle title="New booking" sub="For bookings taken by phone, WhatsApp or at the office. An invoice number is created automatically." />
      <Card><NewBookingForm me={me.id} staff={staff} options={items.map((i) => ({ key: i.key, label: i.title, group: group[i.type], price: i.price }))} /></Card>
    </>
  );
}
