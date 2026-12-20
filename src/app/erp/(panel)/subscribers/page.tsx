import Link from 'next/link';
import { Download } from 'lucide-react';
import { query } from '@/lib/db';
import { can, requireUser } from '@/lib/server/auth';
import { RowButton, DeleteIcon } from '@/components/admin/Actions';
import { Badge, Empty, PageTitle, Pager, btn, fmtDate, inputCls } from '@/components/admin/ui';

export const metadata = { title: 'Newsletter' };

export default async function SubscribersPage({ searchParams }: { searchParams: Promise<{ page?: string; status?: string; q?: string }> }) {
  const me = await requireUser(can.manageEnquiries);
  const sp = await searchParams;
  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);
  const where: string[] = []; const params: string[] = [];
  if (sp.status === 'active' || sp.status === 'unsubscribed') { where.push('status = ?'); params.push(sp.status); }
  if (sp.q) { where.push('email LIKE ?'); params.push(`%${sp.q.slice(0, 100)}%`); }
  const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const [{ n }] = await query<{ n: number }>(`SELECT COUNT(*) AS n FROM newsletter_subscribers ${w}`, params);
  const rows = await query<Record<string, any>>(`SELECT * FROM newsletter_subscribers ${w} ORDER BY id DESC LIMIT 50 OFFSET ${(page - 1) * 50}`, params);
  return (
    <>
      <PageTitle title="Newsletter subscribers" sub={`${n} matching. Export the list to send campaigns from your email tool.`}
        actions={<a href={`/api/erp/subscribers/export?status=${sp.status || ''}`} className={btn.secondary}><Download className="size-4" />Export CSV</a>} />
      <form className="mb-4 flex flex-wrap gap-2" role="search">
        <input name="q" defaultValue={sp.q} placeholder="Search email" aria-label="Search email" className={`${inputCls} max-w-xs`} />
        <select name="status" defaultValue={sp.status || ''} aria-label="Status" className={`${inputCls} w-auto`}>
          <option value="">All</option><option value="active">Active</option><option value="unsubscribed">Unsubscribed</option>
        </select>
        <button className={btn.secondary}>Filter</button>
        <Link href="/erp/subscribers" className={btn.ghost}>Clear</Link>
      </form>
      {rows.length ? (
        <div className="overflow-x-auto rounded-xl border border-ink-100 bg-white">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="border-b border-ink-100 bg-sand-100/60 text-left text-xs font-semibold uppercase tracking-wide text-ink-500">
              <tr><th className="px-4 py-3">Email</th><th className="px-3 py-3">Status</th><th className="px-3 py-3">Source</th><th className="px-3 py-3">Joined</th><th className="px-4 py-3"><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id} className="border-t border-ink-100">
                  <td className="px-4 py-3">{s.email}</td>
                  <td className="px-3 py-3"><Badge value={s.status} /></td>
                  <td className="px-3 py-3 text-ink-500">{s.source || '–'}</td>
                  <td className="px-3 py-3 text-ink-500">{fmtDate(s.created_at)}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    <RowButton path={`/api/erp/subscribers/${s.id}`} method="PATCH" body={{ status: s.status === 'active' ? 'unsubscribed' : 'active' }} className="text-xs font-semibold text-forest-800 hover:underline" label={s.status === 'active' ? 'Unsubscribe' : 'Reactivate'} />
                    {can.manageSettings(me.role) ? <RowButton path={`/api/erp/subscribers/${s.id}`} method="DELETE" danger confirmText={`Delete ${s.email}?`} label={<><DeleteIcon /><span className="sr-only">Delete</span></>} /> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty>No subscribers yet.</Empty>}
      <Pager page={page} pages={Math.max(1, Math.ceil(Number(n) / 50))} href={(p) => `/erp/subscribers?page=${p}&status=${sp.status || ''}&q=${encodeURIComponent(sp.q || '')}`} />
    </>
  );
}
