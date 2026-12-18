import Link from 'next/link';
import { BedDouble, ImageOff, Plus } from 'lucide-react';
import { query } from '@/lib/db';

/** Shown on top of a resort / houseboat edit page: its rooms, with the way to add rooms and photos. */
export async function PropertyRoomsCard({ propertyId }: { propertyId: number }) {
  const rooms = await query<{ id: number; name_en: string | null; name_bn: string; units: number; is_active: number; media_json: string | null; price_per_night: string | null }>(
    'SELECT id, name_en, name_bn, units, is_active, media_json, price_per_night FROM property_rooms WHERE property_id = ? ORDER BY sort_order, id', [propertyId]).catch(() => []);
  const img = (j: string | null) => { try { return (JSON.parse(j || '[]') as { type: string; url: string }[]).find((m) => m.type === 'image')?.url || null; } catch { return null; } };
  const active = rooms.filter((r) => r.is_active);
  return (
    <section className="mb-6 rounded-xl border-2 border-forest-200 bg-white p-5" data-testid="property-rooms-card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900"><BedDouble className="size-5 text-forest-700" />Rooms ({active.length})</h2>
          <p className="text-sm text-ink-500">Each room type with its own photos, price, guests, bed and amenities. Guests book these rooms on the website.</p>
        </div>
        <Link href={`/erp/rooms/${propertyId}`} className="inline-flex items-center gap-2 rounded-md bg-forest-800 px-4 py-2 text-sm font-semibold text-white hover:bg-forest-900">
          {active.length ? 'Manage rooms & photos' : <><Plus className="size-4" />Add rooms & photos</>}
        </Link>
      </div>
      {active.length ? (
        <ul className="mt-4 flex gap-3 overflow-x-auto pb-1">
          {active.map((r) => {
            const src = img(r.media_json);
            return (
              <li key={r.id} className="w-36 shrink-0">
                <Link href={`/erp/rooms/${propertyId}#room-${r.id}`} className="block overflow-hidden rounded-lg border border-ink-100 hover:border-forest-600">
                  <div className="aspect-[4/3] bg-sand-100">{src ? <img src={src} alt="" className="size-full object-cover" loading="lazy" /> : <span className="grid size-full place-items-center text-ink-300"><ImageOff className="size-5" /></span>}</div>
                  <p className="truncate px-2 py-1.5 text-xs font-semibold text-ink-900">{r.name_en || r.name_bn} <span className="font-normal text-ink-500">×{r.units}</span></p>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
