import { notFound } from 'next/navigation';
import { getResource } from '@/lib/admin/resources';
import { getRow, relationOptions } from '@/lib/server/admin-crud';
import { can, requireUser } from '@/lib/server/auth';
import { ResourceForm } from '@/components/admin/ResourceForm';

type Props = { params: Promise<{ resource: string; id: string }> };
export async function generateMetadata({ params }: Props) {
  const r = getResource((await params).resource);
  return { title: r ? `Edit ${r.singular.toLowerCase()}` : 'Not found' };
}

export default async function EditPage({ params }: Props) {
  const p = await params;
  const r = getResource(p.resource);
  const id = Number(p.id);
  if (!r || !Number.isInteger(id) || id <= 0) notFound();
  await requireUser(can[r.perm || 'manageContent']);
  const row = await getRow(r, id);
  if (!row) notFound();
  return <ResourceForm key={`${row.id}:${row.updated_at ?? ''}`} resourceKey={r.key} row={row} relations={await relationOptions(r)} />;
}
