import Link from 'next/link';
import { MessageCircle, Phone } from 'lucide-react';
import { can, requireUser } from '@/lib/server/auth';
import { query } from '@/lib/db';
import { bookingScope, enquiryScope } from '@/lib/server/scope';
import { Empty, PageTitle, Pager, btn, fmtDate, inputCls } from '@/components/admin/ui';

export const metadata = { title: 'Customers' };
type SP = Record<string, string | undefined>;
type Row = { k: string; phone: string; name: string; email: string | null; bookings: number; enquiries: number; spent: string; paid: string; last_at: string; first_at: string };

const PER = 30;
// One guest = one mobile number (last 11 digits), across bookings and enquiries.
const KEY = (col: string) => `RIGHT(REGEXP_REPLACE(${col}, '[^0-9]', ''), 11)`;
const base = (b: string, e: string) => `
  SELECT ${KEY('phone')} AS k, phone, name, email, 1 AS b, 0 AS e,
         CASE WHEN status = 'cancelled' THEN 0 ELSE total END AS spent, paid_amount AS paid, created_at AS at FROM bookings WHERE awaiting_payment = 0 AND ${b}
  UNION ALL
  SELECT ${KEY('phone')} AS k, phone, name, email, 0, 1, 0, 0, created_at FROM enquiries WHERE phone IS NOT NULL AND phone <> '' AND ${e}`;

export default async function CustomersPage({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireUser(can.use('customers'));
  const sp = await searchParams;
  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);
  const q = (sp.q || '').trim().slice(0, 80);
  const sort = sp.sort === 'spent' ? 'spent DESC' : sp.sort === 'bookings' ? 'bookings DESC, last_at DESC' : 'last_at DESC';
  const where = q ? 'HAVING name LIKE ? OR phone LIKE ? OR email LIKE ? OR k LIKE ?' : '';
  const like = `%${q}%`;
  const args = q ? [like, like, like, `%${q.replace(/\D/g, '') || q}%`] : [];
  const grouped = `
    SELECT k, SUBSTRING_INDEX(GROUP_CONCAT(phone ORDER BY at DESC SEPARATOR '\\n'), '\\n', 1) AS phone,
           SUBSTRING_INDEX(GROUP_CONCAT(name ORDER BY at DESC SEPARATOR '\\n'), '\\n', 1) AS name,
           SUBSTRING_INDEX(GROUP_CONCAT(NULLIF(email, '') ORDER BY at DESC SEPARATOR '\\n'), '\\n', 1) AS email,
           SUM(b) AS bookings, SUM(e) AS enquiries, SUM(spent) AS spent, SUM(paid) AS paid, MAX(at) AS last_at, MIN(at) AS first_at
      FROM (${base(bookingScope(me, 'bookings'), enquiryScope(me, 'enquiries'))}) x WHERE k <> '' GROUP BY k ${where}`;
  const [rows, [{ n, total, paid, repeat }]] = await Promise.all([
    query<Row>(`${grouped} ORDER BY ${sort} LIMIT ${PER} OFFSET ${(page - 1) * PER}`, args),
    query<{ n: number; total: string; paid: string; repeat: number }>(
      `SELECT COUNT(*) AS n, COALESCE(SUM(spent), 0) AS total, COALESCE(SUM(paid), 0) AS paid, SUM(bookings > 1) AS \`repeat\` FROM (${grouped}) g`, args),
  ]);
  const pages = Math.max(1, Math.ceil(Number(n) / PER));
  const tk = (v: string | number) => `৳${Math.round(Number(v) || 0).toLocaleString('en-US')}`;
  const qs = (extra: SP) => new URLSearchParams(Object.entries({ ...sp, ...extra }).filter(([, v]) => v) as [string, string][]).toString();

  return (
    <>
      <PageTitle title="Customers" sub="Guests who booked or sent an enquiry, grouped by mobile number. Cancelled bookings are not counted in the total." />
      <div className="mb-4 grid gap-3 sm:grid-cols-4">
        {[['Customers', Number(n).toLocaleString('en-US')], ['Repeat guests', Number(repeat || 0).toLocaleString('en-US')], ['Booked value', tk(total)], ['Received', tk(paid)]].map(([l, v]) => (
          <div key={l} className="rounded-xl border border-ink-100 bg-white px-4 py-3"><p className="text-xs font-semibold uppercase tracking-wide text-ink-500">{l}</p><p className="mt-1 font-display text-xl font-bold text-forest-900">{v}</p></div>
        ))}
      </div>
      <form className="mb-4 flex flex-wrap items-end gap-2" role="search">
        <input name="q" defaultValue={q} placeholder="Name, mobile or email…" aria-label="Search customers" className={`${inputCls} max-w-xs`} />
        <select name="sort" defaultValue={sp.sort || ''} aria-label="Sort" className={`${inputCls} w-auto!`}>
          <option value="">Latest activity</option><option value="spent">Highest value</option><option value="bookings">Most bookings</option>
        </select>
        <button className={btn.secondary}>Search</button>
        <Link href="/erp/customers" className={btn.ghost}>Clear</Link>
      </form>
      {rows.length ? (
        <div className="overflow-x-auto rounded-xl border border-ink-100 bg-white">
          <table className="w-full min-w-[820px] text-sm" data-testid="customers-table">
            <thead className="border-b border-ink-100 bg-sand-100/60 text-left text-xs font-semibold uppercase tracking-wide text-ink-500">
              <tr><th className="px-4 py-3">Guest</th><th className="px-3 py-3">Bookings</th><th className="px-3 py-3">Enquiries</th><th className="px-3 py-3 text-right">Booked</th><th className="px-3 py-3 text-right">Paid</th><th className="px-3 py-3">Last activity</th><th className="px-4 py-3">Contact</th></tr>
            </thead>
            <tbody>
              {rows.map((c) => {
                const wa = c.k.startsWith('01') ? `88${c.k}` : c.k;
                return (
                  <tr key={c.k} className="border-t border-ink-100 hover:bg-sand-100/40">
                    <td className="px-4 py-3"><p className="font-semibold text-ink-900">{c.name}</p><p className="text-xs text-ink-500">{c.phone}{c.email ? ` · ${c.email}` : ''}</p></td>
                    <td className="px-3 py-3">{Number(c.bookings) ? <Link className="font-semibold text-forest-800 hover:underline" href={`/erp/bookings?q=${encodeURIComponent(c.k)}`}>{c.bookings}{Number(c.bookings) > 1 ? ' · repeat' : ''}</Link> : '–'}</td>
                    <td className="px-3 py-3">{Number(c.enquiries) ? <Link className="font-semibold text-forest-800 hover:underline" href={`/erp/enquiries?q=${encodeURIComponent(c.k)}`}>{c.enquiries}</Link> : '–'}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{tk(c.spent)}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{tk(c.paid)}</td>
                    <td className="px-3 py-3 whitespace-nowrap">{fmtDate(c.last_at)}<div className="text-xs text-ink-500">since {fmtDate(c.first_at)}</div></td>
                    <td className="px-4 py-3"><div className="flex gap-1.5">
                      <a href={`tel:${c.phone}`} className={btn.ghost} aria-label={`Call ${c.name}`}><Phone className="size-4" /></a>
                      <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className={btn.ghost} aria-label={`WhatsApp ${c.name}`}><MessageCircle className="size-4" /></a>
                    </div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : <Empty>{q ? 'No customer matches this search.' : 'Customers appear here after the first booking or enquiry.'}</Empty>}
      <div className="mt-4"><Pager page={page} pages={pages} href={(p) => `/erp/customers?${qs({ page: String(p) })}`} /></div>
    </>
  );
}
