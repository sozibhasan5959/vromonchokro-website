import Link from 'next/link';
import type { Score } from '@/lib/server/performance';
import { taka } from './Money';

/** One person's month in the words staff use: leads, calls, closed, sales. */
export function MyScore({ s, title }: { s: Score; title: string }) {
  const rate = s.leads ? Math.round((s.closed / s.leads) * 100) : 0;
  const items: [string, string, string, string][] = [
    ['leads', 'Leads', String(s.leads), s.brought ? `${s.brought} brought by ${title === 'My results' ? 'me' : 'them'}` : 'given or brought'],
    ['calls', 'Calls', String(s.calls), s.reports ? `from ${s.reports} daily report${s.reports > 1 ? 's' : ''}` : 'write them in the daily report'],
    ['closed', 'Customers closed', String(s.closed), s.leads ? `${rate}% of the leads` : 'bookings confirmed'],
    ['bookings', 'Bookings', String(s.bookings), taka(s.sales)],
    ['received', 'Money received', taka(s.received), 'checked payments'],
    ['tasks', 'Tasks finished', String(s.tasks), [s.late ? `${s.late} late` : '', s.sent_back ? `${s.sent_back} sent back` : ''].filter(Boolean).join(', ') || 'none late'],
  ];
  return (
    <section className="rounded-xl border border-ink-100 bg-white p-5" data-testid="my-score">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2"><h2 className="font-bold text-forest-950">{title} <span className="font-normal text-ink-500">this month</span></h2><Link href="/erp/sales" className="text-sm font-semibold text-forest-800 underline">Daily report</Link></div>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
        {items.map(([k, l, v, h]) => <div key={k}><dt className="text-sm text-ink-700">{l}</dt><dd className="text-2xl font-bold tabular-nums text-forest-950" data-testid={`score-${k}`}>{v}</dd><dd className="text-xs text-ink-500">{h}</dd></div>)}
      </dl>
    </section>
  );
}

export function ScoreTable({ rows }: { rows: Score[] }) {
  const max = Math.max(1, ...rows.map((r) => r.sales));
  const R = 'px-3 py-3 text-right tabular-nums whitespace-nowrap';
  const sum = (k: keyof Score) => rows.reduce((s, r) => s + Number(r[k] || 0), 0);
  return (
    <div className="overflow-x-auto rounded-xl border border-ink-100 bg-white">
      <table className="w-full min-w-[820px] text-sm" data-testid="score-table">
        <thead className="border-b border-ink-100 text-left text-xs text-ink-500"><tr><th className="py-3 pl-5 pr-3 font-medium">Person</th>{['Leads', 'Brought', 'Calls', 'Closed', 'Bookings'].map((h) => <th key={h} className="px-3 text-right font-medium">{h}</th>)}<th className="px-3 font-medium">Sales</th><th className="px-3 text-right font-medium">Money received</th><th className="py-3 pl-3 pr-5 text-right font-medium">Tasks</th></tr></thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.user_id} className="border-b border-ink-100" data-testid={`score-${s.user_id}`}>
              <td className="py-3 pl-5 pr-3"><Link href={`/erp/team/${s.user_id}`} className="font-semibold text-forest-800 hover:underline">{s.name}</Link>{s.job_title ? <span className="block text-xs text-ink-500">{s.job_title}</span> : null}</td>
              <td className={R}>{s.leads}</td><td className={R}>{s.brought}</td><td className={R}>{s.calls}</td><td className={`${R} font-bold`}>{s.closed}</td><td className={R}>{s.bookings}</td>
              <td className="px-3 py-3"><span className="flex items-center gap-2"><span aria-hidden className="h-3 w-24 shrink-0"><span className="block h-full rounded-r bg-forest-700" style={{ width: `${s.sales ? Math.max(3, (s.sales / max) * 100) : 0}%` }} /></span><b className="tabular-nums">{taka(s.sales)}</b></span></td>
              <td className={R}>{taka(s.received)}</td>
              <td className={`${R} pr-5`}>{s.tasks} done{s.late ? <span className="font-semibold text-ember-700"> · {s.late} late</span> : null}{s.sent_back ? <span className="block text-xs text-ink-500">{s.sent_back} sent back</span> : null}</td>
            </tr>
          ))}
        </tbody>
        <tfoot><tr className="font-bold"><td className="py-3 pl-5 pr-3">Team</td><td className={R}>{sum('leads')}</td><td className={R}>{sum('brought')}</td><td className={R}>{sum('calls')}</td><td className={R}>{sum('closed')}</td><td className={R}>{sum('bookings')}</td><td className="px-3 py-3 tabular-nums">{taka(sum('sales'))}</td><td className={R}>{taka(sum('received'))}</td><td className={`${R} pr-5`}>{sum('tasks')} done</td></tr></tfoot>
      </table>
    </div>
  );
}
