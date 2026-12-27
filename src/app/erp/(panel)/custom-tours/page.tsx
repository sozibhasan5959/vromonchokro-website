import Link from 'next/link';
import { Plus } from 'lucide-react';
import { query } from '@/lib/db';
import { can, requireUser } from '@/lib/server/auth';
import { dmy } from '@/lib/dates';
import { parseJson } from '@/lib/i18n';
import { nightsOf, REQUEST_STATUS, SOURCES, type Stop } from '@/lib/dream';
import { requestScope } from '@/lib/server/scope';
import { BulkDelete, Pick } from '@/components/admin/BulkDelete';
import { AssignPicker } from '@/components/admin/BookingDesk';
import { DreamBadge } from '@/components/admin/DreamBadge';
import { btn, Empty, fmtDate, inputCls, PageTitle, Pager } from '@/components/admin/ui';

export const metadata = { title: 'Dream tour requests' };
type SP = Record<string, string | undefined>;
type Row = { id: number; reference: string; source: string; status: string; name: string; phone: string; adults: number; children: number; stops: string; start_date: string | null; budget: string | null; budget_per: string; assigned_to: number | null; created_at: string; plans: number };
const PER = 30;

export default async function DreamToursPage({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireUser(can.customTours);
  const sp = await searchParams;
  const w = [requestScope(me)], p: (string | number)[] = [];
  const canDelete = can.deleteBookings(me);
  if (sp.mine) { w.push('r.assigned_to = ?'); p.push(me.id); }
  if (sp.q) { w.push('(r.name LIKE ? OR r.phone LIKE ? OR r.reference LIKE ? OR r.stops LIKE ?)'); p.push(...Array(4).fill(`%${sp.q.replace(/[%_\\]/g, '\\$&')}%`)); }
  const base = w.join(' AND ');
  const counts = await query<{ status: string; n: number }>(`SELECT r.status, COUNT(*) AS n FROM tour_requests r WHERE ${base} GROUP BY r.status`, p);
  const n = (s: string) => Number(counts.find((c) => c.status === s)?.n || 0);
  const all = counts.reduce((s, c) => s + Number(c.n), 0);
  const st = sp.status && REQUEST_STATUS[sp.status] ? sp.status : '';
  const pages = Math.max(1, Math.ceil((st ? n(st) : all) / PER)), page = Math.min(pages, Math.max(1, Number(sp.page) || 1));
  const [rows, users] = await Promise.all([
    query<Row>(`SELECT r.*, (SELECT COUNT(*) FROM tour_plans x WHERE x.request_id = r.id) AS plans FROM tour_requests r WHERE ${base}${st ? ' AND r.status = ?' : ''} ORDER BY r.id DESC LIMIT ${PER} OFFSET ${(page - 1) * PER}`, st ? [...p, st] : p),
    query<{ id: number; name: string }>('SELECT id, name FROM users WHERE is_active = 1 ORDER BY name'),
  ]);
  const qs = (x: SP) => new URLSearchParams(Object.entries({ ...sp, ...x }).filter(([, v]) => v) as [string, string][]).toString();
  return (
    <>
      <PageTitle title="Dream tour requests" sub="Trips guests put together themselves. Open one and make the tour plan with prices from it."
        actions={<Link href="/erp/custom-tours/new" className={btn.primary} data-testid="request-new"><Plus className="size-4" />From WhatsApp or phone</Link>} />
      <nav className="mb-4 flex flex-wrap gap-2" aria-label="Status">
        {[['', 'All', all] as const, ...Object.entries(REQUEST_STATUS).map(([k, l]) => [k, l, n(k)] as const)].map(([k, l, c]) => <Link key={k || 'all'} href={`/erp/custom-tours?${qs({ status: k, page: '' })}`} aria-current={st === k ? 'true' : undefined} className={`rounded-full border px-3 py-1 text-sm font-semibold ${st === k ? 'border-forest-800 bg-forest-800 text-white' : 'border-ink-100 bg-white text-ink-700'}`}>{l} <span className="tabular-nums opacity-70">{c}</span></Link>)}
      </nav>
      <form role="search" className="mb-4 flex flex-wrap items-center gap-2">
        {st ? <input type="hidden" name="status" value={st} /> : null}
        <input name="q" defaultValue={sp.q} placeholder="Name, phone, place…" aria-label="Search" className={`${inputCls} max-w-xs`} />
        <label className="flex items-center gap-2 px-2 py-2 text-sm"><input type="checkbox" name="mine" value="1" defaultChecked={!!sp.mine} className="accent-forest-700" />Given to me</label>
        <button className={btn.secondary}>Search</button>
      </form>
      {rows.length ? (
        <BulkDelete type="requests" ids={rows.map((r) => Number(r.id))} enabled={canDelete}>
        <ul className="grid gap-3 lg:grid-cols-2" data-testid="request-list">
          {rows.map((r) => {
            const stops = parseJson<Stop[]>(r.stops, []);
            const people = r.adults + r.children;
            return (
              <li key={r.id} className={`relative rounded-xl border bg-white p-5 transition hover:border-forest-600 ${r.status === 'new' ? 'border-ember-600/50' : 'border-ink-100'}`}>
                <div className="flex items-start justify-between gap-3"><h2 className="font-display text-lg font-bold leading-snug text-forest-950"><Link href={`/erp/custom-tours/${r.id}`} className="after:absolute after:inset-0">{stops.map((s) => s.place).join(' + ') || 'Place not written yet'}</Link></h2><span className="relative z-10 flex shrink-0 items-center gap-2"><DreamBadge value={r.status} /><Pick id={Number(r.id)} label={r.reference} /></span></div>
                <p className="mt-1 text-sm text-ink-700">{r.name}{r.phone ? `, ${r.phone}` : ''}</p>
                <p className="mt-2 text-sm text-ink-500">{[r.start_date ? dmy(r.start_date) : 'No date yet', nightsOf(stops) ? `${nightsOf(stops)} nights` : 'day trip', `${people} ${people === 1 ? 'person' : 'people'}`, r.budget ? `budget ৳${Number(r.budget).toLocaleString('en-IN')} ${r.budget_per === 'person' ? 'per person' : 'in total'}` : ''].filter(Boolean).join(', ')}</p>
                <div className="mt-3 flex items-center justify-between gap-3 border-t border-ink-100 pt-3 text-xs text-ink-500"><span>{SOURCES[r.source] || r.source}, {fmtDate(r.created_at, true)}{r.plans ? `, ${r.plans} plan${r.plans > 1 ? 's' : ''}` : ''}</span><span className="relative z-10"><AssignPicker path={`/api/erp/custom-tours/${r.id}`} value={r.assigned_to} users={users} disabled={!can.assign(me)} takeAs={me.id} /></span></div>
              </li>
            );
          })}
        </ul>
        </BulkDelete>
      ) : <Empty>{sp.q || st || sp.mine ? 'No request matches.' : 'No request yet. Requests from the website come here, and you can write one down from WhatsApp or a call.'}</Empty>}
      <Pager page={page} pages={pages} href={(x) => `/erp/custom-tours?${qs({ page: String(x) })}`} />
    </>
  );
}
