import Link from 'next/link';
import { query } from '@/lib/db';
import { can, requireUser } from '@/lib/server/auth';
import { parseJson } from '@/lib/i18n';
import { parseVideo } from '@/lib/video';
import { AddMemory, ExternalPost, MemoryActions } from '@/components/admin/MemoriesAdmin';
import { Badge, PageTitle, fmtDate } from '@/components/admin/ui';

export const metadata = { title: 'Guest memories & reviews' };
export const dynamic = 'force-dynamic';

const TABS = [['pending', 'Waiting for review'], ['approved', 'On the website'], ['rejected', 'Rejected']] as const;

export default async function MemoriesAdminPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireUser(can.use('memories'));
  const sp = await searchParams;
  const status = TABS.some(([k]) => k === sp.status) ? sp.status! : 'pending';
  const counts = await query<{ status: string; n: number }>('SELECT status, COUNT(*) AS n FROM memories GROUP BY status').catch(() => []);
  const rows = await query<any>(`SELECT m.*, u.name AS reviewer FROM memories m LEFT JOIN users u ON u.id = m.reviewed_by WHERE m.status = ? ORDER BY ${status === 'approved' ? 'm.is_featured DESC, m.sort_order, m.id DESC' : 'm.id DESC'} LIMIT 200`, [status]).catch(() => null);
  const n = (k: string) => Number(counts.find((c) => c.status === k)?.n || 0);
  return (
    <>
      <PageTitle title="Guest memories & reviews" sub="Reviews, photos and videos guests send from the website. Nothing shows there until you approve it." actions={<><Link href="/memories" target="_blank" className="text-sm font-semibold text-forest-700 hover:underline">View page</Link></>} />
      <AddMemory />
      {rows === null ? <p className="mt-4 rounded-lg bg-amber-50 p-4 text-sm text-amber-800">Import database/migrations/006_offers_media_memories.sql to turn on guest memories.</p> : null}
      <nav className="my-4 flex flex-wrap gap-2" aria-label="Filter">
        {TABS.map(([k, label]) => (
          <Link key={k} href={`/erp/memories?status=${k}`} className={`rounded-full px-4 py-1.5 text-sm font-semibold ${status === k ? 'bg-forest-800 text-white' : 'bg-white text-ink-700 ring-1 ring-ink-100'}`}>{label} ({n(k)})</Link>
        ))}
      </nav>
      {rows?.length ? (
        <ul className="grid gap-4 xl:grid-cols-2" data-testid="memories-admin">
          {rows.map((m: any) => {
            const media = parseJson<{ type: string; url: string }[]>(m.media_json, []);
            const v = parseVideo(m.social_url);
            return (
              <li key={m.id} className="rounded-xl border border-ink-100 bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-forest-950">{m.name} {!media.length && !m.social_url ? <span className="ml-1.5 rounded-full bg-river-100 px-2 py-0.5 text-xs font-semibold text-river-800">Review</span> : null}{m.is_featured ? <span className="ml-1 text-xs text-amber-600">★ featured</span> : null}</p>
                    <p className="text-sm text-ink-500">{[m.trip, m.location, m.phone, m.email].filter(Boolean).join(' · ')}</p>
                  </div>
                  <div className="text-right text-xs text-ink-500"><Badge value={m.status} /><br />{fmtDate(m.created_at, true)}{m.source === 'staff' ? ' · added by staff' : ''}{m.reviewer ? <><br />by {m.reviewer}</> : null}</div>
                </div>
                {m.rating ? <p className="mt-1 text-sm text-amber-600" data-testid="erp-memory-rating">{'★'.repeat(m.rating)}{'☆'.repeat(5 - m.rating)} <span className="text-ink-500">{m.rating}/5</span></p> : null}
                {m.story ? <p className="mt-2 whitespace-pre-line text-sm text-ink-700">{m.story}</p> : null}
                {media.length ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {media.map((x) => (
                      <a key={x.url} href={x.url} target="_blank" rel="noreferrer" className="block size-28 overflow-hidden rounded-lg bg-black">
                        {x.type === 'video' ? <video src={x.url} preload="metadata" muted className="size-full object-cover" /> : <img src={x.url} alt="" className="size-full object-cover" />}
                      </a>
                    ))}
                  </div>
                ) : null}
                {m.social_url ? <div className="mt-2 text-sm">{v ? <span className="mr-2 rounded bg-sky-100 px-1.5 py-0.5 text-xs font-semibold text-sky-800">{v.label}</span> : null}<ExternalPost url={m.social_url} /></div> : null}
                <div className="mt-4"><MemoryActions id={m.id} status={m.status} featured={!!m.is_featured} /></div>
              </li>
            );
          })}
        </ul>
      ) : rows ? <p className="rounded-xl bg-white p-10 text-center text-sm text-ink-500">Nothing here.</p> : null}
    </>
  );
}
