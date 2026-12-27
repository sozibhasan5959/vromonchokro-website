import { Download } from 'lucide-react';
import { CleanupForm } from '@/components/admin/CleanupForm';
import { PageTitle, btn } from '@/components/admin/ui';
import { dhakaToday } from '@/lib/dates';
import { can, requireUser } from '@/lib/server/auth';
import { countKinds, KINDS } from '@/lib/server/cleanup';

export const metadata = { title: 'Clear test data' };
export const dynamic = 'force-dynamic';

export default async function CleanupPage() {
  await requireUser(can.deleteBookings);
  return (
    <>
      <PageTitle title="Clear test data" sub="Empty the test bookings and payments before the real start. Tours, rooms, photos, settings and staff accounts are never touched here."
        actions={<a href="/api/erp/backup" className={btn.primary}><Download className="size-4" />Download a backup first</a>} />
      <CleanupForm kinds={KINDS.map(({ key, group, label, hint }) => ({ key, group, label, hint }))} counts={await countKinds(null)} today={dhakaToday()} />
    </>
  );
}
