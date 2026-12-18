import Link from 'next/link';
import { BedDouble, ImageOff, Ship, Hotel } from 'lucide-react';
import { query } from '@/lib/db';
import { can, requireUser } from '@/lib/server/auth';
import { PageTitle } from '@/components/admin/ui';
import { cn } from '@/lib/cn';

export const metadata = { title: 'Rooms & photos' };
export const dynamic = 'force-dynamic';

type P = { id: number; type: string; name_en: string | null; name_bn: string; status: string; cover_image: string | null };
type R = { id: number; property_id: number; name_en: string | null; name_bn: string; units: number; is_active: number; media_json: string | null; price_per_night: string | null };

const firstImage = (j: string | null) => { try { return (JSON.parse(j || '[]') as { type: string; url: string }[]).find((m) => m.type === 'image')?.url || null; } catch { return null; } };
const mediaCount = (j: string | null) => { try { return (JSON.parse(j || '[]') as unknown[]).length; } catch { return 0; } };

/** Every resort and houseboat with its rooms: where staff add rooms, photos, prices and amenities. */
export default async function RoomsIndex() {
  await requireUser((r) => can.editBookings(r) || can.manageContent(r));
  const [props, rooms] = await Promise.all([
    query<P>("SELECT id, type, name_en, name_bn, status, cover_image FROM properties WHERE status <> 'archived' ORDER BY type, sort_order, id"),
    query<R>('SELECT id, property_id, name_en, name_bn, units, is_active, media_json, price_per_night FROM property_rooms ORDER BY sort_order, id'),
  ]);
  const groups = [['resort', 'Resorts', Hotel], ['houseboat', 'Houseboats', Ship]] as const;
  return (
    <>
      <PageTitle title="Rooms & photos" sub="Add each room type of every resort and houseboat with photos, price, guests, bed and amenities. Guests see these rooms on the website and book the ones they want." />
      {groups.map(([type, label, Icon]) => {
        const list = props.filter((p) => p.type === type);
        if (!list.length) return null;
        return (
          <section key={type} className="mb-8">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-ink-500"><Icon className="size-4" />{label}</h2>
            <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3" data-testid={`rooms-${type}`}>
              {list.map((p) => {
                const rs = rooms.filter((r) => r.property_id === p.id);
                const active = rs.filter((r) => r.is_active);
                const noPhoto = active.filter((r) => !firstImage(r.media_json)).length;
                return (
                  <li key={p.id}>
                    <Link href={`/erp/rooms/${p.id}`} data-property={p.id} className="group block overflow-hidden rounded-xl border border-ink-100 bg-white transition hover:border-forest-600 hover:shadow-md">
                      <div className="flex items-start justify-between gap-3 p-4">
                        <div className="min-w-0">
                          <b className="block truncate text-ink-900 group-hover:text-forest-800">{p.name_en || p.name_bn}</b>
                          <span className="text-xs text-ink-500">{active.length} room types · {active.reduce((s, r) => s + Number(r.units), 0)} rooms{p.status !== 'published' ? ` · ${p.status}` : ''}</span>
                        </div>
                        <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold', !active.length ? 'bg-ember-50 text-ember-700' : noPhoto ? 'bg-amber-100 text-amber-800' : 'bg-forest-100 text-forest-800')}>
                          {!active.length ? 'No rooms yet' : noPhoto ? `${noPhoto} without photos` : 'Ready'}
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-1 px-4 pb-4">
                        {active.slice(0, 4).map((r) => {
                          const img = firstImage(r.media_json);
                          return (
                            <div key={r.id} className="relative aspect-[4/3] overflow-hidden rounded-md bg-sand-100" title={r.name_en || r.name_bn}>
                              {img ? <img src={img} alt="" className="size-full object-cover" loading="lazy" /> : <span className="grid size-full place-items-center text-ink-300"><ImageOff className="size-5" /></span>}
                              <span className="absolute inset-x-0 bottom-0 truncate bg-black/50 px-1 py-0.5 text-[10px] text-white">{r.name_en || r.name_bn}{mediaCount(r.media_json) ? ` · ${mediaCount(r.media_json)}` : ''}</span>
                            </div>
                          );
                        })}
                        {!active.length ? <span className="col-span-4 flex items-center gap-2 rounded-md bg-sand-50 p-3 text-xs text-ink-500"><BedDouble className="size-4" />Click to add rooms</span> : null}
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      {!props.length ? <p className="text-sm text-ink-500">Add resorts or houseboats under Travel content first.</p> : null}
    </>
  );
}
