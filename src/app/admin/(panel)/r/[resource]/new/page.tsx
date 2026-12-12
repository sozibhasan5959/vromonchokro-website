import { notFound } from 'next/navigation';
import { getResource } from '@/lib/admin/resources';
import { relationOptions } from '@/lib/server/admin-crud';
import { can, requireUser } from '@/lib/server/auth';
import { ResourceForm } from '@/components/admin/ResourceForm';

type Props = { params: Promise<{ resource: string }> };
export async function generateMetadata({ params }: Props) {
  const r = getResource((await params).resource);
  return { title: r ? `New ${r.singular.toLowerCase()}` : 'Not found' };
}

export default async function NewPage({ params }: Props) {
  const r = getResource((await params).resource);
  if (!r || r.canCreate === false) notFound();
  await requireUser(can[r.perm || 'manageContent']);
  return <ResourceForm resourceKey={r.key} row={null} relations={await relationOptions(r)} />;
}
