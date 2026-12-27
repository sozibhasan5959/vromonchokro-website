import { dhakaToday, dmy } from '@/lib/dates';
import Link from 'next/link';
import { CalendarPlus, FileText, ListPlus, Wallet, Inbox, CalendarDays, Map, Mail, AlertTriangle, ArrowRight } from 'lucide-react';
import { query } from '@/lib/db';
import { can, requireUser, type SessionUser } from '@/lib/server/auth';
import { bookingScope, enquiryScope } from '@/lib/server/scope';
import { scores } from '@/lib/server/performance';
import { staffList } from '@/lib/server/bookings';
import { AddLead } from '@/components/admin/AddLead';
import { MoneyPanel, type RangeSP } from '@/components/admin/Money';
import { MyScore, ScoreTable } from '@/components/admin/Scores';
import { Badge, Card, PageTitle, btn, fmtDate, inputCls } from '@/components/admin/ui';
import { Search } from 'lucide-react';
import { TeamToday } from '@/components/admin/TeamToday';
import { AttendanceCard } from '@/components/admin/Attendance';
import { officePlace, officeRules, today as attendanceToday } from '@/lib/server/attendance';

export const metadata = { title: 'Dashboard' };

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ denied?: string } & RangeSP> }) {
  const me = await requireUser();
  const sp = await searchParams;
  const { denied } = sp;
  const eScope = enquiryScope(me, 'enquiries'), bScope = bookingScope(me, 'bookings');
  const month = dhakaToday().slice(0, 7);
  const [[c], recent, byStatus, drafts] = await Promise.all([
    query<Record<string, number>>(`SELECT
      (SELECT COUNT(*) FROM enquiries WHERE status = 'new' AND ${eScope}) AS new_enq,
      (SELECT COUNT(*) FROM enquiries WHERE created_at >= DATE_FORMAT(NOW(), '%Y-%m-01') AND ${eScope}) AS month_enq,
      (SELECT COUNT(*) FROM contact_messages WHERE is_read = 0) AS unread,
      (SELECT COUNT(*) FROM events WHERE status = 'published' AND COALESCE(end_at, start_at) >= NOW()) AS upcoming,
      (SELECT COUNT(*) FROM tours WHERE status = 'published') AS tours,
      (SELECT COUNT(*) FROM newsletter_subscribers WHERE status = 'active') AS subs`),
    query<Record<string, any>>(`SELECT id, reference, name, phone, item_title, destination, kind, status, created_at FROM enquiries WHERE ${eScope} ORDER BY id DESC LIMIT 8`),
    query<{ status: string; n: number }>(`SELECT status, COUNT(*) AS n FROM enquiries WHERE ${eScope} GROUP BY status`),
    query<{ t: string; id: number; title: string; status: string; updated_at: string }>(`
      (SELECT 'tours' AS t, id, title_bn AS title, status, updated_at FROM tours WHERE status IN ('draft','scheduled'))
      UNION ALL (SELECT 'events', id, title_bn, status, updated_at FROM events WHERE status IN ('draft','scheduled'))
      UNION ALL (SELECT 'blog', id, title_bn, status, updated_at FROM blog_posts WHERE status IN ('draft','scheduled'))
      ORDER BY updated_at DESC LIMIT 6`),
  ]);
  const showBookings = can.manageBookings(me);
  const [bk] = showBookings ? await query<Record<string, string>>(`SELECT
      (SELECT COUNT(*) FROM bookings WHERE status = 'pending' AND awaiting_payment = 0 AND ${bScope}) AS pending,
      (SELECT COUNT(*) FROM bookings WHERE awaiting_payment = 0 AND created_at >= DATE_FORMAT(NOW(), '%Y-%m-01') AND ${bScope}) AS month,
      (SELECT COUNT(*) FROM bookings WHERE status = 'confirmed' AND check_in BETWEEN CURDATE() AND CURDATE() + INTERVAL 7 DAY AND ${bScope}) AS week,
      (SELECT COUNT(*) FROM booking_payments p JOIN bookings b ON b.id = p.booking_id WHERE p.status = 'pending' AND ${bookingScope(me)}) AS pay_pending,
      (SELECT COALESCE(SUM(total - paid_amount), 0) FROM bookings WHERE awaiting_payment = 0 AND status <> 'cancelled' AND total > paid_amount AND ${bScope}) AS due`).catch(() => [null]) : [null];
  // The whole money picture is for people who see every booking and payment; the others see what they received themselves.
  const money = showBookings && can.seeAll(me) && can.viewPayments(me);
  const [mine, team] = await Promise.all([
    can.headTeam(me) ? [] : scores(`${month}-01`, dhakaToday(), me.id).catch(() => []),
    can.headTeam(me) ? scores(`${month}-01`, dhakaToday()).catch(() => []) : [],
  ]);
  const latestBookings = showBookings ? await query<Record<string, any>>(`SELECT id, invoice_no, name, phone, item_title, destination, status, payment_status, check_in FROM bookings WHERE awaiting_payment = 0 AND ${bScope} ORDER BY id DESC LIMIT 6`).catch(() => []) : [];
  const tk = (n: unknown) => `৳${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
  const seeEnq = can.manageEnquiries(me);
  const quickUsers = seeEnq ? await staffList() : [];
  const stats = [
    { label: 'New enquiries', value: c.new_enq, href: '/erp/enquiries?status=new', icon: Inbox, tone: Number(c.new_enq) ? 'text-ember-600' : 'text-forest-800', show: seeEnq },
    { label: 'Enquiries this month', value: c.month_enq, href: '/erp/enquiries', icon: Inbox, tone: 'text-forest-800', show: seeEnq },
    { label: 'Unread messages', value: c.unread, href: '/erp/messages', icon: Mail, tone: 'text-forest-800', show: can.use('messages')(me) },
    { label: 'Upcoming events', value: c.upcoming, href: '/erp/r/events', icon: CalendarDays, tone: 'text-forest-800', show: can.use('events')(me) },
    { label: 'Published tours', value: c.tours, href: '/erp/r/tours', icon: Map, tone: 'text-forest-800', show: can.use('tours')(me) },
  ].filter((s) => s.show);
  const myDrafts = drafts.filter((d) => can.use(d.t)(me));
  const statusMap = Object.fromEntries(byStatus.map((s) => [s.status, Number(s.n)]));

  return (
    <>
      <PageTitle title={`Hello, ${me.name.split(' ')[0]}`} sub="Here is what needs attention today." />
      {denied ? <p className="mb-4 rounded-md bg-ember-50 px-4 py-3 text-sm text-ember-700">That section is not open for you.</p> : null}
      <QuickActions me={me} users={quickUsers} />
      <AttendanceToday userId={me.id} />
      {mine[0] ? <div className="mb-6"><MyScore s={mine[0]} title="My results" /></div> : null}
      <TeamToday me={me} />
      {money ? <MoneyPanel sp={sp} base="/erp" expenses={can.use('expenses')(me)} /> : null}
      {team.length > 1 ? (
        <section className="mb-6"><div className="mb-3 flex items-baseline justify-between gap-3"><h2 className="text-lg font-bold text-forest-950">Team results <span className="font-normal text-ink-500">this month</span></h2><Link href="/erp/performance" className="text-sm font-semibold text-forest-800 underline">Other dates</Link></div><ScoreTable rows={[...team].sort((a, b) => b.sales - a.sales || b.closed - a.closed || b.leads - a.leads)} /></section>
      ) : null}
      {Number(c.upcoming) === 0 && can.use('events')(me) ? (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-sand-300 bg-sand-200/60 px-4 py-3 text-sm text-ink-700">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-ember-600" />
          <p>No upcoming events are published, so the homepage shows the &ldquo;no upcoming events&rdquo; message. <Link href="/erp/r/events/new" className="font-semibold text-forest-800 underline">Add an event</Link></p>
        </div>
      ) : null}
      {showBookings && bk ? (
        <section className="mb-6 rounded-xl border border-ink-100 bg-white p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-500">Reservations</h2>
            <form action="/erp/bookings" className="flex gap-2" role="search">
              <input name="q" placeholder="Invoice no., phone or trx ID" aria-label="Find booking" className={`${inputCls} w-64`} />
              <button className={btn.primary}><Search className="size-4" />Find</button>
            </form>
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
            {([['To confirm', bk.pending, '/erp/bookings?status=pending'], ['Bookings this month', bk.month, '/erp/bookings'], ['Trips in next 7 days', bk.week, '/erp/bookings?status=confirmed'],
              ...(can.viewPayments(me) ? [['Payments to check', bk.pay_pending, '/erp/payments?status=pending']] : []), [can.seeAll(me) ? 'Total due' : 'Still due (mine and free)', tk(bk.due), '/erp/bookings?pay=due']] as [string, string, string][]).map(([l, v, h]) => (
              <Link key={l} href={h} className="rounded-lg bg-sand-100/70 p-3 hover:bg-sand-100"><p className="font-display text-2xl font-bold text-forest-900">{v}</p><p className="text-xs text-ink-500">{l}</p></Link>
            ))}
          </div>
          {latestBookings.length ? (
            <div className="-mx-5 mt-4 overflow-x-auto border-t border-ink-100">
              <table className="w-full min-w-[600px] text-sm"><tbody>
                {latestBookings.map((b) => (
                  <tr key={b.id} className="border-t border-ink-100 first:border-0">
                    <td className="px-5 py-2.5"><Link href={`/erp/bookings/${b.id}`} className="font-mono font-semibold text-forest-800 hover:underline">{b.invoice_no}</Link></td>
                    <td className="px-2 py-2.5">{b.name}<span className="ml-2 text-xs text-ink-500">{b.phone}</span></td>
                    <td className="max-w-[220px] truncate px-2 py-2.5 text-ink-700">{b.item_title || b.destination}</td>
                    <td className="px-2 py-2.5 text-xs">{dmy(b.check_in)}</td>
                    <td className="px-5 py-2.5 text-right"><span className="inline-flex gap-1"><Badge value={b.status} /><Badge value={b.payment_status} /></span></td>
                  </tr>
                ))}
              </tbody></table>
            </div>
          ) : null}
        </section>
      ) : null}
      {stats.length ? <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="group rounded-xl border border-ink-100 bg-white p-4 transition hover:border-forest-600">
            <s.icon className="size-5 text-ink-300" />
            <p className={`mt-3 font-display text-3xl font-bold ${s.tone}`}>{s.value}</p>
            <p className="mt-1 text-sm text-ink-500">{s.label}</p>
          </Link>
        ))}
      </div> : null}
      <div className={`mt-6 grid items-start gap-6 ${seeEnq ? 'xl:grid-cols-[1fr_340px]' : 'md:grid-cols-2'}`}>
        {seeEnq ? <Card title="Latest enquiries">
          {recent.length ? (
            <div className="-mx-5 overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <tbody>
                  {recent.map((e) => (
                    <tr key={e.id} className="border-t border-ink-100 first:border-0">
                      <td className="px-5 py-3"><Link href={`/erp/enquiries/${e.id}`} className="font-semibold text-forest-800 hover:underline">{e.reference}</Link><div className="text-xs text-ink-500">{fmtDate(e.created_at, true)}</div></td>
                      <td className="px-2 py-3">{e.name}<div className="text-xs text-ink-500">{e.phone}</div></td>
                      <td className="max-w-[240px] truncate px-2 py-3 text-ink-700">{e.item_title || e.destination || e.kind}</td>
                      <td className="px-5 py-3 text-right"><Badge value={e.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="text-sm text-ink-500">No enquiries yet. They appear here as soon as someone submits a booking or trip form.</p>}
          <Link href="/erp/enquiries" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-forest-800">All enquiries <ArrowRight className="size-4" /></Link>
        </Card> : null}
        <div className={seeEnq ? 'space-y-6' : 'contents'}>
          {seeEnq ? <Card title="Pipeline">
            <ul className="space-y-2 text-sm">
              {['new', 'contacted', 'follow_up', 'confirmed', 'cancelled'].map((s) => (
                <li key={s} className="flex items-center justify-between"><Link href={`/erp/enquiries?status=${s}`}><Badge value={s} /></Link><span className="font-semibold">{statusMap[s] || 0}</span></li>
              ))}
            </ul>
          </Card> : null}
          {can.use('tours', 'events', 'blog')(me) ? <Card title="Drafts & scheduled">
            {myDrafts.length ? (
              <ul className="space-y-3 text-sm">
                {myDrafts.map((d) => (
                  <li key={`${d.t}-${d.id}`} className="flex items-start justify-between gap-3">
                    <Link href={`/erp/r/${d.t}/${d.id}`} className="line-clamp-2 hover:underline">{d.title}</Link>
                    <Badge value={d.status} />
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-ink-500">Nothing waiting.</p>}
          </Card> : null}
          {can.use('subscribers')(me) ? <Card title="Newsletter"><p className="text-sm"><span className="font-display text-2xl font-bold text-forest-800">{c.subs}</span> active subscribers</p></Card> : null}
        </div>
      </div>
    </>
  );
}

/** The things people do most, one tap away. */
function QuickActions({ me, users }: { me: SessionUser; users: { id: number; name: string }[] }) {
  const go = [
    can.manageBookings(me) && ['/erp/bookings/new', 'New booking', CalendarPlus], can.assign(me) && ['/erp/tasks', 'Give work', ListPlus],
    can.use('expenses')(me) && ['/erp/r/expenses/new', 'Write an expense', Wallet], can.use('sales')(me) && ['/erp/sales', 'Daily report', FileText],
  ].filter(Boolean) as [string, string, typeof Map][];
  return (
    <div className="mb-6 flex flex-wrap gap-2" data-testid="quick-actions">
      {can.manageEnquiries(me) ? <AddLead users={users} me={me.id} canAssign={can.assign(me)} /> : null}
      {go.map(([h, l, Icon]) => <Link key={h} href={h} className={btn.secondary}><Icon className="size-4" />{l}</Link>)}
    </div>
  );
}

async function AttendanceToday({ userId }: { userId: number }) {
  const [row, rules, office] = await Promise.all([attendanceToday(userId).catch(() => null), officeRules(), officePlace().catch(() => null)]);
  return <AttendanceCard row={row} start={rules.start} office={office} />;
}
