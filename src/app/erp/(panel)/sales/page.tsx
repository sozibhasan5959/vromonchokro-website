import { DateInput } from '@/components/DateInput';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Pencil } from 'lucide-react';
import { can, requireUser } from '@/lib/server/auth';
import { dhakaToday } from '@/lib/dates';
import { canEditDay, dayReport, members, monthReport, nextMonth, type SalesReport } from '@/lib/server/sales';
import { SalesReportForm } from '@/components/admin/SalesReportForm';
import { PageTitle, btn } from '@/components/admin/ui';
import { cn } from '@/lib/cn';

export const metadata = { title: 'Sales reports' };
export const dynamic = 'force-dynamic';

const tk = (n: number | string | null | undefined) => `৳${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const addDays = (day: string, n: number) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const prevMonth = (ym: string) => { const d = new Date(`${ym}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); };
const fmtDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const fmtMonth = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

type Sum = { leads: number; calls: number; bookings: number; sales: number; collected: number; days: number; erpN: number; erpTotal: number };
const empty = (): Sum => ({ leads: 0, calls: 0, bookings: 0, sales: 0, collected: 0, days: 0, erpN: 0, erpTotal: 0 });
function add(s: Sum, r: SalesReport) {
  s.leads += Number(r.leads); s.calls += Number(r.calls); s.bookings += Number(r.bookings_count);
  s.sales += Number(r.sales_amount); s.collected += Number(r.collected_amount); s.days += 1;
}

/**
 * Team sales reports: everyone submits a short report each day; the month view adds the days up.
 * Admins see the whole team and can correct anyone's report; staff see and edit their own.
 */
export default async function SalesPage({ searchParams }: { searchParams: Promise<{ view?: string; d?: string; m?: string; u?: string }> }) {
  const me = await requireUser();
  const head = can.assignTasks(me.role);
  const today = dhakaToday();
  const sp = await searchParams;
  const view = sp.view === 'month' ? 'month' : 'day';
  const day = /^\d{4}-\d{2}-\d{2}$/.test(sp.d || '') && sp.d! <= today && !Number.isNaN(Date.parse(sp.d!)) ? sp.d! : today;
  const month = /^\d{4}-\d{2}$/.test(sp.m || '') && sp.m! <= today.slice(0, 7) ? sp.m! : day.slice(0, 7);
  const team = await members();
  // Staff only ever see themselves; an admin can open one member's month or edit one member's day.
  const pickU = head && /^\d+$/.test(sp.u || '') && team.some((t) => t.id === Number(sp.u)) ? Number(sp.u) : null;
  const subject = head ? pickU : me.id;
  const nameOf = (id: number) => team.find((t) => t.id === id)?.name || `#${id}`;

  const tabs = (
    <div className="mb-5 inline-flex rounded-lg border border-ink-100 bg-white p-1 text-sm font-semibold" role="tablist">
      <Link href={`/erp/sales?view=day&d=${day}`} className={cn('rounded-md px-4 py-1.5', view === 'day' ? 'bg-forest-800 text-white' : 'text-ink-700 hover:bg-sand-100')} data-testid="sales-tab-day">Daily</Link>
      <Link href={`/erp/sales?view=month&m=${month}`} className={cn('rounded-md px-4 py-1.5', view === 'month' ? 'bg-forest-800 text-white' : 'text-ink-700 hover:bg-sand-100')} data-testid="sales-tab-month">Monthly</Link>
    </div>
  );

  if (view === 'day') {
    const { reports, erp } = await dayReport(day, head ? undefined : me.id);
    const formUser = pickU || me.id;
    const mine = reports.find((r) => r.user_id === formUser) || null;
    const erpOf = (id: number) => { const x = erp.filter((e) => Number(e.user_id) === id); return x.length ? { n: x.reduce((s, e) => s + Number(e.n), 0), total: x.reduce((s, e) => s + Number(e.total), 0) } : null; };
    const rows = head ? team : team.filter((t) => t.id === me.id);
    const sum = empty();
    reports.forEach((r) => add(sum, r));
    return (
      <>
        <PageTitle title="Sales reports" sub={head ? 'Everyone submits a short report at the end of the day. See who has reported, and the month adds up by itself.' : 'Submit your report at the end of each day. You can correct it for the last 7 days.'} />
        {tabs}
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Link href={`/erp/sales?view=day&d=${addDays(day, -1)}${pickU ? `&u=${pickU}` : ''}`} className={btn.ghost} aria-label="Previous day"><ChevronLeft className="size-4" /></Link>
          <h2 className="min-w-44 text-center font-semibold" data-testid="sales-day">{fmtDay(day)}{day === today ? ' · today' : ''}</h2>
          {day < today ? <Link href={`/erp/sales?view=day&d=${addDays(day, 1)}${pickU ? `&u=${pickU}` : ''}`} className={btn.ghost} aria-label="Next day"><ChevronRight className="size-4" /></Link> : <span className="w-9" />}
          <form className="flex items-center gap-2" action="/erp/sales">
            <input type="hidden" name="view" value="day" />
            <span className="block w-40"><DateInput name="d" max={today} defaultValue={day} required className="w-full rounded-md border border-ink-100 px-2 py-1.5 text-sm" aria-label="Pick a day" /></span>
            <button className={btn.secondary}>Go</button>
          </form>
        </div>
        <SalesReportForm day={day} userId={formUser} forName={formUser !== me.id ? nameOf(formUser) : null} value={mine} canEdit={canEditDay(day, head)} canDelete={head} erp={erpOf(formUser)} />
        {head ? (
          <section className="mt-6 rounded-xl border border-ink-100 bg-white p-5">
            <h2 className="mb-1 text-sm font-semibold uppercase tracking-wide text-ink-500">Team on {fmtDay(day)}</h2>
            <p className="mb-3 text-sm text-ink-600">{reports.length} of {team.length} submitted. &quot;ERP&quot; is the bookings each person took in the ERP that day, for comparison.</p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm" data-testid="sales-team-day">
                <thead className="text-left text-xs text-ink-500"><tr><th className="py-2 pr-3">Member</th><th className="pr-3 text-right">Leads</th><th className="pr-3 text-right">Calls</th><th className="pr-3 text-right">Bookings</th><th className="pr-3 text-right">Sales</th><th className="pr-3 text-right">Collected</th><th className="pr-3">Note</th><th className="pr-3 text-right">ERP</th><th /></tr></thead>
                <tbody className="divide-y divide-ink-100">
                  {rows.map((t) => {
                    const r = reports.find((x) => x.user_id === t.id);
                    const e = erpOf(t.id);
                    return (
                      <tr key={t.id} className={cn(!r && 'text-ink-400')} data-testid="sales-row">
                        <td className="py-2 pr-3"><b className={r ? 'text-ink-900' : ''}>{t.name}</b>{t.job_title ? <span className="block text-xs text-ink-500">{t.job_title}</span> : null}</td>
                        {r ? <>
                          <td className="pr-3 text-right">{r.leads}</td><td className="pr-3 text-right">{r.calls}</td><td className="pr-3 text-right">{r.bookings_count}</td>
                          <td className="pr-3 text-right font-semibold">{tk(r.sales_amount)}</td><td className="pr-3 text-right">{tk(r.collected_amount)}</td>
                          <td className="max-w-64 truncate pr-3 text-xs" title={r.note || ''}>{r.note || '–'}</td>
                        </> : <td colSpan={6} className="pr-3 text-xs font-semibold text-ember-700">Not submitted</td>}
                        <td className="whitespace-nowrap pr-3 text-right text-xs">{e ? `${e.n} · ${tk(e.total)}` : '–'}</td>
                        <td><Link href={`/erp/sales?view=day&d=${day}&u=${t.id}`} className={btn.ghost} aria-label={`Edit ${t.name}'s report`}><Pencil className="size-4" /></Link></td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot><tr className="border-t-2 border-ink-100 font-semibold"><td className="py-2 pr-3">Total</td><td className="pr-3 text-right">{sum.leads}</td><td className="pr-3 text-right">{sum.calls}</td><td className="pr-3 text-right">{sum.bookings}</td><td className="pr-3 text-right">{tk(sum.sales)}</td><td className="pr-3 text-right">{tk(sum.collected)}</td><td colSpan={3} /></tr></tfoot>
              </table>
            </div>
          </section>
        ) : null}
      </>
    );
  }

  // Month
  const { from, to, reports, erp } = await monthReport(month, subject || undefined);
  const nav = (
    <div className="mb-4 flex items-center gap-2">
      <Link href={`/erp/sales?view=month&m=${prevMonth(month)}${pickU ? `&u=${pickU}` : ''}`} className={btn.ghost} aria-label="Previous month"><ChevronLeft className="size-4" /></Link>
      <h2 className="min-w-40 text-center font-semibold" data-testid="sales-month">{fmtMonth(month)}</h2>
      {month < today.slice(0, 7) ? <Link href={`/erp/sales?view=month&m=${nextMonth(month)}${pickU ? `&u=${pickU}` : ''}`} className={btn.ghost} aria-label="Next month"><ChevronRight className="size-4" /></Link> : <span className="w-9" />}
    </div>
  );

  if (subject) {
    // One member: day by day.
    const days: string[] = [];
    for (let d = from; d <= to && d <= today; d = addDays(d, 1)) days.push(d);
    const sum = empty();
    reports.forEach((r) => add(sum, r));
    erp.forEach((e) => { sum.erpN += Number(e.n); sum.erpTotal += Number(e.total); });
    return (
      <>
        <PageTitle title="Sales reports" sub={head ? `${nameOf(subject)} · day by day` : 'Your reports this month, day by day.'}
          actions={head ? <Link className={btn.secondary} href={`/erp/sales?view=month&m=${month}`}>Whole team</Link> : undefined} />
        {tabs}
        {nav}
        <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-5" data-testid="sales-month-kpis">
          {[['Days reported', `${sum.days} / ${days.length}`], ['Leads', sum.leads], ['Bookings closed', sum.bookings], ['Sales value', tk(sum.sales)], ['Cash collected', tk(sum.collected)]].map(([l, v]) => (
            <div key={String(l)} className="rounded-xl border border-ink-100 bg-white p-4"><p className="text-xl font-bold text-forest-950">{v}</p><p className="text-xs text-ink-500">{l}</p></div>
          ))}
        </div>
        <section className="rounded-xl border border-ink-100 bg-white p-5">
          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-testid="sales-member-month">
              <thead className="text-left text-xs text-ink-500"><tr><th className="py-2 pr-3">Day</th><th className="pr-3 text-right">Leads</th><th className="pr-3 text-right">Calls</th><th className="pr-3 text-right">Bookings</th><th className="pr-3 text-right">Sales</th><th className="pr-3 text-right">Collected</th><th className="pr-3">Note</th><th className="pr-3 text-right">ERP</th><th /></tr></thead>
              <tbody className="divide-y divide-ink-100">
                {[...days].reverse().map((d) => {
                  const r = reports.find((x) => x.day === d);
                  const e = erp.filter((x) => x.d === d);
                  const en = e.reduce((s, x) => s + Number(x.n), 0), et = e.reduce((s, x) => s + Number(x.total), 0);
                  return (
                    <tr key={d} className={cn(!r && 'text-ink-400')}>
                      <td className="whitespace-nowrap py-2 pr-3">{fmtDay(d)}</td>
                      {r ? <>
                        <td className="pr-3 text-right">{r.leads}</td><td className="pr-3 text-right">{r.calls}</td><td className="pr-3 text-right">{r.bookings_count}</td>
                        <td className="pr-3 text-right font-semibold text-ink-900">{tk(r.sales_amount)}</td><td className="pr-3 text-right">{tk(r.collected_amount)}</td>
                        <td className="max-w-64 truncate pr-3 text-xs" title={r.note || ''}>{r.note || '–'}</td>
                      </> : <td colSpan={6} className="pr-3 text-xs">Not submitted</td>}
                      <td className="whitespace-nowrap pr-3 text-right text-xs">{en ? `${en} · ${tk(et)}` : '–'}</td>
                      <td>{canEditDay(d, head) ? <Link href={`/erp/sales?view=day&d=${d}${head ? `&u=${subject}` : ''}`} className={btn.ghost} aria-label={`Edit ${d}`}><Pencil className="size-4" /></Link> : null}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot><tr className="border-t-2 border-ink-100 font-semibold"><td className="py-2 pr-3">Month</td><td className="pr-3 text-right">{sum.leads}</td><td className="pr-3 text-right">{sum.calls}</td><td className="pr-3 text-right">{sum.bookings}</td><td className="pr-3 text-right">{tk(sum.sales)}</td><td className="pr-3 text-right">{tk(sum.collected)}</td><td /><td className="whitespace-nowrap pr-3 text-right text-xs">{sum.erpN} · {tk(sum.erpTotal)}</td><td /></tr></tfoot>
            </table>
          </div>
        </section>
      </>
    );
  }

  // Whole team, one row per member.
  const sums = new Map<number, Sum>(team.map((t) => [t.id, empty()]));
  for (const r of reports) { const s = sums.get(r.user_id); if (s) add(s, r); }
  for (const e of erp) { const s = sums.get(Number(e.user_id)); if (s) { s.erpN += Number(e.n); s.erpTotal += Number(e.total); } }
  const total = empty();
  for (const s of sums.values()) (Object.keys(total) as (keyof Sum)[]).forEach((k) => { total[k] += s[k]; });
  const workDays = Math.max(1, Math.round((Date.parse(month === today.slice(0, 7) ? today : to) - Date.parse(from)) / 864e5) + 1);
  const ranked = [...team].sort((a, b) => sums.get(b.id)!.sales - sums.get(a.id)!.sales);
  return (
    <>
      <PageTitle title="Sales reports" sub="The month for the whole team, from everyone's daily reports. Open a member to see their days." />
      {tabs}
      {nav}
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[['Sales value', tk(total.sales)], ['Cash collected', tk(total.collected)], ['Bookings closed', total.bookings], ['Leads', total.leads], ['ERP bookings', `${total.erpN} · ${tk(total.erpTotal)}`]].map(([l, v]) => (
          <div key={String(l)} className="rounded-xl border border-ink-100 bg-white p-4"><p className="text-xl font-bold text-forest-950">{v}</p><p className="text-xs text-ink-500">{l} · {fmtMonth(month)}</p></div>
        ))}
      </div>
      <section className="rounded-xl border border-ink-100 bg-white p-5">
        <div className="overflow-x-auto">
          <table className="w-full text-sm" data-testid="sales-team-month">
            <thead className="text-left text-xs text-ink-500"><tr><th className="py-2 pr-3">Member</th><th className="pr-3 text-right">Days reported</th><th className="pr-3 text-right">Leads</th><th className="pr-3 text-right">Calls</th><th className="pr-3 text-right">Bookings</th><th className="pr-3 text-right">Sales</th><th className="pr-3 text-right">Collected</th><th className="pr-3 text-right">ERP</th></tr></thead>
            <tbody className="divide-y divide-ink-100">
              {ranked.map((t) => {
                const s = sums.get(t.id)!;
                return (
                  <tr key={t.id} data-testid="sales-row">
                    <td className="py-2 pr-3"><Link className="font-semibold text-forest-800 underline" href={`/erp/sales?view=month&m=${month}&u=${t.id}`}>{t.name}</Link>{t.job_title ? <span className="block text-xs text-ink-500">{t.job_title}</span> : null}</td>
                    <td className={cn('pr-3 text-right', s.days < workDays ? 'text-ember-700' : '')}>{s.days} / {workDays}</td>
                    <td className="pr-3 text-right">{s.leads}</td><td className="pr-3 text-right">{s.calls}</td><td className="pr-3 text-right">{s.bookings}</td>
                    <td className="pr-3 text-right font-semibold">{tk(s.sales)}</td><td className="pr-3 text-right">{tk(s.collected)}</td>
                    <td className="whitespace-nowrap pr-3 text-right text-xs">{s.erpN} · {tk(s.erpTotal)}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot><tr className="border-t-2 border-ink-100 font-semibold"><td className="py-2 pr-3">Team</td><td /><td className="pr-3 text-right">{total.leads}</td><td className="pr-3 text-right">{total.calls}</td><td className="pr-3 text-right">{total.bookings}</td><td className="pr-3 text-right">{tk(total.sales)}</td><td className="pr-3 text-right">{tk(total.collected)}</td><td className="whitespace-nowrap pr-3 text-right text-xs">{total.erpN} · {tk(total.erpTotal)}</td></tr></tfoot>
          </table>
        </div>
      </section>
    </>
  );
}
