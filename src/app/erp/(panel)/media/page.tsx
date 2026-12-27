import { query } from '@/lib/db';
import { can, requireUser } from '@/lib/server/auth';
import { MediaLibrary } from '@/components/admin/MediaLibrary';
import { PageTitle, Pager, inputCls, btn } from '@/components/admin/ui';

export const metadata = { title: 'Media library' };

export default async function MediaPage({ searchParams }: { searchParams: Promise<{ page?: string; q?: string }> }) {
  await requireUser(can.use('gallery'));
  const sp = await searchParams;
  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);
  const q = (sp.q || '').slice(0, 100);
  const where = q ? 'WHERE original_name LIKE ? OR alt_bn LIKE ? OR alt_en LIKE ? OR folder LIKE ?' : '';
  const params = q ? Array(4).fill(`%${q}%`) : [];
  const [{ n }] = await query<{ n: number }>(`SELECT COUNT(*) AS n FROM media ${where}`, params);
  const rows = await query<any>(`SELECT * FROM media ${where} ORDER BY id DESC LIMIT 60 OFFSET ${(page - 1) * 60}`, params);
  return (
    <>
      <PageTitle title="Media library" sub={`${n} file${Number(n) === 1 ? '' : 's'}`} />
      <form className="mb-4 flex gap-2" role="search"><input name="q" defaultValue={q} placeholder="Search files" aria-label="Search files" className={`${inputCls} max-w-xs`} /><button className={btn.secondary}>Search</button></form>
      <MediaLibrary items={rows} />
      <Pager page={page} pages={Math.max(1, Math.ceil(Number(n) / 60))} href={(p) => `/erp/media?page=${p}&q=${encodeURIComponent(q)}`} />
    </>
  );
}
