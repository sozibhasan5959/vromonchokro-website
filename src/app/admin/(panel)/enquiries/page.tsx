import Link from 'next/link';
import { Download } from 'lucide-react';
import { can, requireUser } from '@/lib/server/auth';
import { ENQ_KINDS, ENQ_STATUSES, listEnquiries } from '@/lib/server/enquiries';
import { Badge, Empty, PageTitle, Pager, btn, fmtDate, inputCls } from '@/components/admin/ui';

export const metadata = { title: 'Bookings & enquiries' };
type SP = Record<string, string | undefined>;

export default async function EnquiriesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireUser(can.manageEnquiries);
  const sp = await searchParams;
  const f = { status: sp.status, kind: sp.kind, q: sp.q, from: sp.from, to: sp.to, assigned: sp.mine ? String(me.id) : undefined };
  const data = await listEnquiries(f, Number(sp.page) || 1);
  const qs = (extra: SP = {}) => new URLSearchParams(Object.entries({ ...sp, ...extra }).filter(([, v]) => v) as [string, string][]).toString();

  return (
    <>
      <PageTitle title="Bookings & enquiries" sub={`${data.total} matching. Enquiries are requests, never automatic confirmations.`}
        actions={<a className={btn.secondary} href={`/api/admin/enquiries/export?${qs({ page: '' })}`}><Download className="size-4" />Export CSV</a>} />
      <nav className="mb-4 flex flex-wrap gap-2" aria-label="Status">
        {['', ...ENQ_STATUSES].map((s) => (
          <Link key={s || 'all'} href={`/admin/enquiries?${qs({ status: s, page: '' })}`} aria-current={(sp.status || '') === s ? 'true' : undefined}
            className={`rounded-full border px-3 py-1 text-sm font-semibold ${(sp.status || '') === s ? 'border-forest-800 bg-forest-800 text-white' : 'border-ink-100 bg-white text-ink-700'}`}>
            {s ? s.replace('_', '-').replace(/^./, (c) => c.toUpperCase()) : 'All'}
          </Link>
        ))}
      </nav>
      <form className="mb-4 flex flex-wrap items-end gap-2" role="search">
        {sp.status ? <input type="hidden" name="status" value={sp.status} /> : null}
        <input name="q" defaultValue={sp.q} placeholder="Reference, name, phone…" aria-label="Search" className={`${inputCls} max-w-xs`} />
        <select name="kind" defaultValue={sp.kind || ''} aria-label="Type" className={`${inputCls} w-auto`}>
          <option value="">All types</option>
          {ENQ_KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
        </select>
        <label className="text-xs text-ink-500">From<input type="date" name="from" defaultValue={sp.from} className={`${inputCls} block w-auto`} /></label>
        <label className="text-xs text-ink-500">To<input type="date" name="to" defaultValue={sp.to} className={`${inputCls} block w-auto`} /></label>
        <label className="flex items-center gap-2 px-2 py-2 text-sm"><input type="checkbox" name="mine" value="1" defaultChecked={!!sp.mine} className="accent-forest-700" />Assigned to me</label>
        <button className={btn.secondary}>Filter</button>
        <Link href="/admin/enquiries" className={btn.ghost}>Clear</Link>
      </form>
      {data.rows.length ? (
        <div className="overflow-x-auto rounded-xl border border-ink-100 bg-white">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="border-b border-ink-100 bg-sand-100/60 text-left text-xs font-semibold uppercase tracking-wide text-ink-500">
              <tr><th className="px-4 py-3">Reference</th><th className="px-3 py-3">Guest</th><th className="px-3 py-3">Request</th><th className="px-3 py-3">Travel</th><th className="px-3 py-3">Assigned</th><th className="px-4 py-3">Status</th></tr>
            </thead>
            <tbody>
              {data.rows.map((e) => (
                <tr key={e.id} className={`border-t border-ink-100 hover:bg-sand-100/40 ${e.status === 'new' ? 'font-medium' : ''}`}>
                  <td className="px-4 py-3"><Link href={`/admin/enquiries/${e.id}`} className="font-semibold text-forest-800 hover:underline">{e.reference}</Link><div className="text-xs text-ink-500">{fmtDate(e.created_at, true)}</div></td>
                  <td className="px-3 py-3">{e.name}<div className="text-xs text-ink-500">{e.phone}</div></td>
                  <td className="max-w-[260px] px-3 py-3"><span className="line-clamp-2">{e.item_title || e.destination || '–'}</span><div className="text-xs capitalize text-ink-500">{e.kind}</div></td>
                  <td className="px-3 py-3 whitespace-nowrap">{e.travel_date || '–'}<div className="text-xs text-ink-500">{e.adults} adult{e.adults === 1 ? '' : 's'}{e.children ? `, ${e.children} child` : ''}</div></td>
                  <td className="px-3 py-3 text-ink-700">{e.assignee || '–'}</td>
                  <td className="px-4 py-3"><Badge value={e.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty>No enquiries match.</Empty>}
      <Pager page={data.page} pages={data.pages} href={(p) => `/admin/enquiries?${qs({ page: String(p) })}`} />
    </>
  );
}
