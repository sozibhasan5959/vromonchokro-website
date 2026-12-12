import Link from 'next/link';
import { Inbox, CalendarDays, Map, Mail, AlertTriangle, ArrowRight } from 'lucide-react';
import { query } from '@/lib/db';
import { requireUser } from '@/lib/server/auth';
import { Badge, Card, PageTitle, fmtDate } from '@/components/admin/ui';

export const metadata = { title: 'Dashboard' };

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const me = await requireUser();
  const { denied } = await searchParams;
  const [[c], recent, byStatus, drafts] = await Promise.all([
    query<Record<string, number>>(`SELECT
      (SELECT COUNT(*) FROM enquiries WHERE status = 'new') AS new_enq,
      (SELECT COUNT(*) FROM enquiries WHERE created_at >= DATE_FORMAT(NOW(), '%Y-%m-01')) AS month_enq,
      (SELECT COUNT(*) FROM contact_messages WHERE is_read = 0) AS unread,
      (SELECT COUNT(*) FROM events WHERE status = 'published' AND COALESCE(end_at, start_at) >= NOW()) AS upcoming,
      (SELECT COUNT(*) FROM tours WHERE status = 'published') AS tours,
      (SELECT COUNT(*) FROM newsletter_subscribers WHERE status = 'active') AS subs`),
    query<Record<string, any>>('SELECT id, reference, name, phone, item_title, kind, status, created_at FROM enquiries ORDER BY id DESC LIMIT 8'),
    query<{ status: string; n: number }>('SELECT status, COUNT(*) AS n FROM enquiries GROUP BY status'),
    query<{ t: string; id: number; title: string; status: string; updated_at: string }>(`
      (SELECT 'tours' AS t, id, title_bn AS title, status, updated_at FROM tours WHERE status IN ('draft','scheduled'))
      UNION ALL (SELECT 'events', id, title_bn, status, updated_at FROM events WHERE status IN ('draft','scheduled'))
      UNION ALL (SELECT 'blog', id, title_bn, status, updated_at FROM blog_posts WHERE status IN ('draft','scheduled'))
      ORDER BY updated_at DESC LIMIT 6`),
  ]);
  const stats = [
    { label: 'New enquiries', value: c.new_enq, href: '/admin/enquiries?status=new', icon: Inbox, tone: Number(c.new_enq) ? 'text-ember-600' : 'text-forest-800' },
    { label: 'Enquiries this month', value: c.month_enq, href: '/admin/enquiries', icon: Inbox, tone: 'text-forest-800' },
    { label: 'Unread messages', value: c.unread, href: '/admin/messages', icon: Mail, tone: 'text-forest-800' },
    { label: 'Upcoming events', value: c.upcoming, href: '/admin/r/events', icon: CalendarDays, tone: 'text-forest-800' },
    { label: 'Published tours', value: c.tours, href: '/admin/r/tours', icon: Map, tone: 'text-forest-800' },
  ];
  const statusMap = Object.fromEntries(byStatus.map((s) => [s.status, Number(s.n)]));

  return (
    <>
      <PageTitle title={`Hello, ${me.name.split(' ')[0]}`} sub="Here is what needs attention today." />
      {denied ? <p className="mb-4 rounded-md bg-ember-50 px-4 py-3 text-sm text-ember-700">Your role does not have access to that section.</p> : null}
      {Number(c.upcoming) === 0 ? (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-sand-300 bg-sand-200/60 px-4 py-3 text-sm text-ink-700">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-ember-600" />
          <p>No upcoming events are published, so the homepage shows the &ldquo;no upcoming events&rdquo; message. <Link href="/admin/r/events/new" className="font-semibold text-forest-800 underline">Add an event</Link></p>
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="group rounded-xl border border-ink-100 bg-white p-4 transition hover:border-forest-600">
            <s.icon className="size-5 text-ink-300" />
            <p className={`mt-3 font-display text-3xl font-bold ${s.tone}`}>{s.value}</p>
            <p className="mt-1 text-sm text-ink-500">{s.label}</p>
          </Link>
        ))}
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_340px]">
        <Card title="Latest enquiries">
          {recent.length ? (
            <div className="-mx-5 overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <tbody>
                  {recent.map((e) => (
                    <tr key={e.id} className="border-t border-ink-100 first:border-0">
                      <td className="px-5 py-3"><Link href={`/admin/enquiries/${e.id}`} className="font-semibold text-forest-800 hover:underline">{e.reference}</Link><div className="text-xs text-ink-500">{fmtDate(e.created_at, true)}</div></td>
                      <td className="px-2 py-3">{e.name}<div className="text-xs text-ink-500">{e.phone}</div></td>
                      <td className="max-w-[240px] truncate px-2 py-3 text-ink-700">{e.item_title || e.kind}</td>
                      <td className="px-5 py-3 text-right"><Badge value={e.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="text-sm text-ink-500">No enquiries yet. They appear here as soon as someone submits a booking or trip form.</p>}
          <Link href="/admin/enquiries" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-forest-800">All enquiries <ArrowRight className="size-4" /></Link>
        </Card>
        <div className="space-y-6">
          <Card title="Pipeline">
            <ul className="space-y-2 text-sm">
              {['new', 'contacted', 'follow_up', 'confirmed', 'cancelled'].map((s) => (
                <li key={s} className="flex items-center justify-between"><Link href={`/admin/enquiries?status=${s}`}><Badge value={s} /></Link><span className="font-semibold">{statusMap[s] || 0}</span></li>
              ))}
            </ul>
          </Card>
          <Card title="Drafts & scheduled">
            {drafts.length ? (
              <ul className="space-y-3 text-sm">
                {drafts.map((d) => (
                  <li key={`${d.t}-${d.id}`} className="flex items-start justify-between gap-3">
                    <Link href={`/admin/r/${d.t}/${d.id}`} className="line-clamp-2 hover:underline">{d.title}</Link>
                    <Badge value={d.status} />
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-ink-500">Nothing waiting.</p>}
          </Card>
          <Card title="Newsletter"><p className="text-sm"><span className="font-display text-2xl font-bold text-forest-800">{c.subs}</span> active subscribers</p></Card>
        </div>
      </div>
    </>
  );
}
