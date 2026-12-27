import Link from 'next/link';
import { ArrowDownRight, ArrowLeft, ArrowUpRight, Download } from 'lucide-react';
import { DateInput } from '@/components/DateInput';
import { DeviceIcon, LiveVisitors, VisitChart } from '@/components/admin/Analytics';
import { Card, Empty, PageTitle, Pager, btn, fmtDate, inputCls } from '@/components/admin/ui';
import { dhakaToday, dmy } from '@/lib/dates';
import { breakdown, dayRows, firstDay, journey, liveNow, pageNames, PRESETS, rangeOf, resultsIn, series, totals, visitorRows, type Slice } from '@/lib/server/analytics';
import { can, requireUser } from '@/lib/server/auth';

export const metadata = { title: 'Website visitors' };
export const dynamic = 'force-dynamic';

type SP = Record<string, string | undefined>;
const num = (n: number) => n.toLocaleString('en-IN');
const time = (s: number) => (s < 60 ? `${Math.round(s)} sec` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} sec`);
const PER = 30;

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requireUser(can.use('analytics'));
  const sp = await searchParams;
  if (/^[a-z0-9]{16}$/.test(sp.visitor || '')) return <Visitor id={sp.visitor!} />;

  const r = rangeOf(sp);
  const today = dhakaToday();
  const quick = (k: string) => { const x = rangeOf({ r: k }); return totals(x.from, x.to); };
  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);
  const [live, since, tToday, tYest, tMonth, tLast, now, before, points, br, byDay, people, done] = await Promise.all([
    liveNow(), firstDay(), quick('today'), quick('yesterday'), quick('month'), quick('lastmonth'),
    totals(r.from, r.to), totals(r.prevFrom, r.prevTo), series(r.from, r.to, r.unit), breakdown(r.from, r.to), dayRows(r.from, r.to), visitorRows(r.from, r.to, sp.q || '', page, PER), resultsIn(r.from, r.to),
  ]);
  const names = await pageNames([...br.pages.map((p) => p.name), ...people.rows.map((p) => p.last_path)]);
  const label = r.from === r.to ? dmy(r.from) : `${dmy(r.from)} to ${dmy(r.to)}`;
  const qs = (x: SP) => new URLSearchParams(Object.entries({ r: sp.r, from: sp.from, to: sp.to, q: sp.q, ...x }).filter(([, v]) => v) as [string, string][]).toString();
  // Comparing with days before counting began would show a rise that never happened.
  const comparable = !!since && since <= r.prevFrom;
  const kpis: { l: string; v: string; a?: number; b?: number; s?: string }[] = [
    { l: 'Visitors', v: num(now.visitors), a: now.visitors, b: before.visitors, s: 'different people (browsers)' },
    { l: 'Visits', v: num(now.visits), a: now.visits, b: before.visits, s: 'a new visit after 30 minutes away' },
    { l: 'Pages opened', v: num(now.views), a: now.views, b: before.views, s: now.visits ? `${(now.views / now.visits).toFixed(1)} per visit` : '' },
    { l: 'Time per visit', v: now.visits ? time(now.seconds / now.visits) : '–', s: 'with the page in front' },
    { l: 'Bookings from the website', v: num(done.bookings), s: now.visitors ? `${((done.bookings / now.visitors) * 100).toFixed(1)}% of visitors` : '' },
    { l: 'Enquiries from the website', v: num(done.enquiries), s: 'questions and dream tour requests' },
  ];

  return (
    <>
      <PageTitle title="Website visitors" sub={since ? `Counted by your own website since ${dmy(since)}. Search engine robots and signed-in team members are not counted.` : 'Counting has just started. The first visitor shows up here as soon as someone opens the website.'} />
      <LiveVisitors start={live} />

      <dl className="mb-6 grid grid-cols-2 overflow-hidden rounded-xl border border-ink-100 bg-white sm:grid-cols-4 sm:divide-x sm:divide-ink-100" data-testid="visit-quick">
        {([['Today', tToday, 'today'], ['Yesterday', tYest, 'yesterday'], ['This month', tMonth, 'month'], ['Last month', tLast, 'lastmonth']] as const).map(([l, t, k]) => (
          <Link key={k} href={`/erp/analytics?r=${k}`} className="px-5 py-4 hover:bg-sand-100/50"><dt className="text-sm text-ink-500">{l}</dt><dd className="text-3xl font-bold text-forest-950">{num(t.visitors)}<span className="ml-1.5 text-xs font-normal text-ink-500">visitors</span></dd><dd className="text-xs text-ink-500">{num(t.views)} pages opened</dd></Link>
        ))}
      </dl>

      <div className="mb-4 flex flex-wrap items-end gap-2" id="range">
        <nav className="flex flex-wrap gap-1.5" aria-label="Period">
          {PRESETS.map(([k, l]) => <Link key={k} href={`/erp/analytics?r=${k}#range`} aria-current={r.key === k ? 'true' : undefined} className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${r.key === k ? 'border-forest-800 bg-forest-800 text-white' : 'border-ink-100 bg-white text-ink-700 hover:border-forest-600'}`}>{l}</Link>)}
        </nav>
        <form action="/erp/analytics#range" className="flex flex-wrap items-end gap-2">
          <label className="text-xs text-ink-500">From<span className="block w-36"><DateInput name="from" max={today} defaultValue={r.key === 'custom' ? r.from : ''} className={inputCls} /></span></label>
          <label className="text-xs text-ink-500">To<span className="block w-36"><DateInput name="to" max={today} defaultValue={r.key === 'custom' ? r.to : ''} className={inputCls} /></span></label>
          <button className={btn.secondary}>Show</button>
        </form>
      </div>

      <section className="mb-6 rounded-xl border border-ink-100 bg-white p-5">
        <div className="mb-5 grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-3 xl:grid-cols-6" data-testid="visit-kpis">
          {kpis.map((k) => {
            const change = comparable && k.a !== undefined && k.b ? Math.round(((k.a - k.b) / k.b) * 100) : null;
            return (
              <div key={k.l}><p className="text-sm text-ink-500">{k.l}</p><p className="text-2xl font-bold text-forest-950">{k.v}</p>
                {change !== null ? <p className={`flex items-center gap-1 text-xs font-semibold ${change >= 0 ? 'text-emerald-700' : 'text-ember-700'}`}>{change >= 0 ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}{Math.abs(change)}% {change >= 0 ? 'more' : 'less'} than the days before</p> : <p className="text-xs text-ink-500">{k.s}</p>}
              </div>
            );
          })}
        </div>
        <h2 className="mb-3 text-sm font-semibold text-ink-700">Visitors per {r.unit} <span className="font-normal text-ink-500">({label})</span></h2>
        <VisitChart points={points} unit={r.unit} />
      </section>

      <div className="mb-6 grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card title="Pages people open"><Bars rows={br.pages.slice(0, 15).map((p) => ({ ...p, label: names(p.name), hint: p.name }))} link /></Card>
        <div className="space-y-6">
          <Card title="Where they come from"><Bars rows={br.sources.map((x) => ({ ...x, label: x.name }))} /></Card>
          <Card title="Device and language"><Bars rows={[...br.devices.map((x) => ({ ...x, label: x.name.replace(/^./, (c) => c.toUpperCase()) }))]} /><hr className="my-4 border-ink-100" /><Bars rows={br.langs.map((x) => ({ ...x, label: x.name === 'bn' ? 'Bengali pages' : 'English pages' }))} /></Card>
        </div>
      </div>

      <section className="mb-6" id="people">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div><h2 className="text-lg font-bold text-forest-950">Visitors and IP addresses</h2><p className="text-sm text-ink-500">{num(people.total)} in this period, latest first. Open one to see every page they looked at.</p></div>
          <div className="flex flex-wrap items-end gap-2">
            <form action="/erp/analytics#people" className="flex gap-2" role="search">{(['r', 'from', 'to'] as const).map((k) => (sp[k] ? <input key={k} type="hidden" name={k} value={sp[k]} /> : null))}<input name="q" defaultValue={sp.q} placeholder="IP address or page" aria-label="Find a visitor" className={`${inputCls} w-52`} /><button className={btn.secondary}>Find</button></form>
            <a className={btn.secondary} href={`/api/erp/analytics/export?kind=visitors&${qs({})}`}><Download className="size-4" />CSV</a>
          </div>
        </div>
        {people.rows.length ? (
          <div className="overflow-x-auto rounded-xl border border-ink-100 bg-white">
            <table className="w-full min-w-[820px] text-sm" data-testid="visitor-table">
              <thead className="border-b border-ink-100 text-left text-xs text-ink-500"><tr>{['IP address', 'Device', 'Came from', 'Last page', 'Pages', 'First seen', 'Last seen'].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr></thead>
              <tbody>{people.rows.map((v) => (
                <tr key={v.visitor} className="border-t border-ink-100 hover:bg-sand-100/40">
                  <td className="px-4 py-2.5"><Link href={`/erp/analytics?visitor=${v.visitor}`} className="break-all font-mono text-xs font-semibold text-forest-800 hover:underline">{v.ip}</Link></td>
                  <td className="px-4 py-2.5"><span className="flex items-center gap-2"><DeviceIcon device={v.device} />{v.browser}, {v.os}</span></td>
                  <td className="px-4 py-2.5">{v.source || '–'}</td>
                  <td className="max-w-56 truncate px-4 py-2.5" title={v.last_path}>{names(v.last_path)}</td>
                  <td className="px-4 py-2.5 tabular-nums">{Number(v.views)}{Number(v.visits) > 1 ? <span className="text-xs text-ink-500"> in {Number(v.visits)} visits</span> : ''}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-xs">{fmtDate(v.first_at, true)}</td><td className="whitespace-nowrap px-4 py-2.5 text-xs">{fmtDate(v.last_at, true)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <Empty>{sp.q ? 'No visitor matches.' : 'No visitors in this period.'}</Empty>}
        <Pager page={page} pages={Math.max(1, Math.ceil(people.total / PER))} href={(p) => `/erp/analytics?${qs({ page: String(p) })}#people`} />
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3"><h2 className="text-lg font-bold text-forest-950">Day by day</h2><a className={btn.secondary} href={`/api/erp/analytics/export?kind=days&${qs({ q: '' })}`}><Download className="size-4" />CSV</a></div>
        {byDay.length ? (
          <div className="max-h-[28rem] overflow-auto rounded-xl border border-ink-100 bg-white">
            <table className="w-full text-sm" data-testid="visit-days">
              <thead className="sticky top-0 bg-white text-left text-xs text-ink-500 shadow-[0_1px_0_var(--color-ink-100)]"><tr><th className="px-4 py-3">Day</th>{['Visitors', 'Visits', 'Pages opened', 'IP addresses'].map((h) => <th key={h} className="px-4 py-3 text-right">{h}</th>)}</tr></thead>
              <tbody>{byDay.map((d) => <tr key={d.d} className="border-t border-ink-100"><td className="px-4 py-2.5"><Link href={`/erp/analytics?from=${d.d}&to=${d.d}#range`} className="font-semibold text-forest-800 hover:underline">{dmy(d.d)}</Link></td>{[d.visitors, d.visits, d.views, d.ips].map((n, i) => <td key={i} className="px-4 py-2.5 text-right tabular-nums">{num(n)}</td>)}</tr>)}</tbody>
            </table>
          </div>
        ) : <Empty>No visitors in this period.</Empty>}
      </section>
    </>
  );
}

function Bars({ rows, link = false }: { rows: (Slice & { label: string; hint?: string })[]; link?: boolean }) {
  if (!rows.length) return <p className="text-sm text-ink-500">Nothing yet.</p>;
  const top = Math.max(...rows.map((r) => r.visitors), 1);
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.name} className="text-sm">
          <div className="flex items-baseline justify-between gap-3">
            {link && !r.name.includes('…') ? <a href={r.name} target="_blank" rel="noopener" title={r.hint} className="min-w-0 truncate text-ink-900 hover:underline">{r.label}</a> : <span className="min-w-0 truncate text-ink-900">{r.label}</span>}
            <span className="shrink-0 tabular-nums"><b className="text-ink-900">{num(r.visitors)}</b><span className="text-xs text-ink-500"> visitors, {num(r.views)} views</span></span>
          </div>
          <span className="mt-1 block h-1.5 rounded-full bg-sand-100"><span className="block h-full rounded-full bg-forest-700" style={{ width: `${(r.visitors / top) * 100}%` }} /></span>
        </li>
      ))}
    </ul>
  );
}

async function Visitor({ id }: { id: string }) {
  const rows = await journey(id);
  const names = await pageNames(rows.map((r) => r.path));
  const last = rows[0];
  return (
    <>
      <Link href="/erp/analytics" className="mb-4 inline-flex items-center gap-1 text-sm text-ink-500 hover:text-ink-900"><ArrowLeft className="size-4" />Website visitors</Link>
      <PageTitle title={last ? last.ip : 'Visitor'} sub={last ? `${last.browser}, ${last.os} (${last.device}). ${rows.length} page${rows.length === 1 ? '' : 's'} opened.` : undefined}
        actions={last ? <Link className={btn.secondary} href={`/erp/analytics?r=1y&q=${encodeURIComponent(last.ip)}#people`}>Others on this IP</Link> : undefined} />
      {rows.length ? (
        <ol className="overflow-hidden rounded-xl border border-ink-100 bg-white text-sm" data-testid="visitor-journey">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-t border-ink-100 px-5 py-3 first:border-0">
              <span className="w-32 shrink-0 text-xs text-ink-500">{fmtDate(r.created_at, true)}</span>
              <span className="min-w-0 flex-1"><b className="text-ink-900">{names(r.path)}</b> <span className="text-xs text-ink-500">{r.path}{r.locale === 'bn' ? ' (Bengali)' : ''}</span>{Number(r.entry) ? <span className="ml-2 rounded-full bg-forest-100 px-2 py-0.5 text-xs font-semibold text-forest-800">Visit started{r.source ? `, from ${r.source}` : ''}</span> : null}</span>
              <span className="text-xs text-ink-500">{time(Number(r.seconds))}</span>
            </li>
          ))}
        </ol>
      ) : <Empty>This visitor is not in the records.</Empty>}
    </>
  );
}
