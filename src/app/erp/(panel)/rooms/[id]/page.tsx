import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CalendarRange, ExternalLink, Pencil } from 'lucide-react';
import { queryOne } from '@/lib/db';
import { deckNames } from '@/lib/boat-layout';
import { can, requireUser } from '@/lib/server/auth';
import { listRooms, loadSource } from '@/lib/server/availability';
import { RoomsEditor, SheetImport } from '@/components/admin/AvailabilityAdmin';
import { PageTitle, btn } from '@/components/admin/ui';

export const metadata = { title: 'Rooms & photos' };
export const dynamic = 'force-dynamic';

export default async function PropertyRooms({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser((r) => can.editBookings(r) || can.manageContent(r));
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const p = await queryOne<{ id: number; name_en: string | null; name_bn: string; type: string; slug: string; status: string; decks: string | null }>('SELECT id, name_en, name_bn, type, slug, status, decks FROM properties WHERE id = ?', [id]);
  if (!p) notFound();
  const [rooms, src] = await Promise.all([listRooms(id), loadSource(id)]);
  const { grid_map: _g, ...source } = src || ({} as Record<string, unknown>);
  void _g;
  const url = `/api/erp/availability/${id}`;
  const section = p.type === 'houseboat' ? 'houseboats' : 'resorts';
  return (
    <>
      <PageTitle title={`Rooms · ${p.name_en || p.name_bn}`} sub={<span><span className="capitalize">{p.type}</span> · {rooms.filter((r) => r.is_active).length} active room types{p.status !== 'published' ? ` · ${p.status} (not on the website)` : ''}</span>}
        actions={<>
          <Link className={btn.secondary} href="/erp/rooms">All properties</Link>
          {can.manageBookings(me.role) ? <Link className={btn.secondary} href={`/erp/availability/${id}`}><CalendarRange className="size-4" />Calendar</Link> : null}
          {can.manageContent(me.role) ? <Link className={btn.secondary} href={`/erp/r/${section}/${id}`}><Pencil className="size-4" />Edit {p.type}</Link> : null}
          <a className={btn.secondary} href={`/${section}/${p.slug}#availability`} target="_blank" rel="noreferrer"><ExternalLink className="size-4" />View on website</a>
        </>} />
      <div className="space-y-6">
        <RoomsEditor rooms={rooms} url={url} canEdit decks={p.type === 'houseboat' ? deckNames(p.decks) : null} />
        <SheetImport url={url} source={src ? (source as never) : null} />
      </div>
    </>
  );
}
