import { notFound } from 'next/navigation';
import { can, requireUser } from '@/lib/server/auth';
import { seesEnquiry } from '@/lib/server/scope';
import { getRequest } from '@/lib/server/dream';
import { RequestForm } from '@/components/admin/DreamAdmin';
import { PageTitle } from '@/components/admin/ui';

export const metadata = { title: 'Write down a request' };

/** Also opens with ?edit=ID to correct a request. */
export default async function NewDreamTour({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const me = await requireUser(can.customTours);
  const { edit } = await searchParams;
  const r = edit ? await getRequest(Number(edit) || 0) : null;
  if (edit && (!r || !seesEnquiry(me, r as unknown as Record<string, unknown>))) notFound();
  return (
    <>
      <PageTitle title={r ? `Change request ${r.reference}` : 'Write down a request'} sub={r ? undefined : 'For guests who write on WhatsApp or Facebook, or call. Only the name is needed; add the rest when you know it.'} />
      <RequestForm request={r ? { ...r } : undefined} />
    </>
  );
}
