import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { can, requireUser } from '@/lib/server/auth';
import { dhakaNow, monthReport, officeRules, today } from '@/lib/server/attendance';
import { AttendanceCard, AttendanceGrid } from '@/components/admin/Attendance';
import { PageTitle, btn } from '@/components/admin/ui';

export const metadata = { title: 'Attendance' };

const shift = (ym: string, n: number) => { const d = new Date(`${ym}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };

export default async function AttendancePage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const me = await requireUser();
  const head = can.assignTasks(me.role);
  const now = dhakaNow();
  const sp = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(sp.month || '') && sp.month! <= now.slice(0, 7) ? sp.month! : now.slice(0, 7);
  const [report, rules, mine] = await Promise.all([monthReport(month, head ? undefined : me.id), officeRules(), today(me.id)]);
  const label = new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const self = report.people.find((p) => p.id === me.id);
  return (
    <>
      <PageTitle title="Attendance" sub={head ? 'Everyone taps "I\'m in" on the dashboard when they reach the office. Working days with no check-in count as absent.' : 'Your days in the office this month.'} />
      <AttendanceCard row={mine} start={rules.start} />
      {self ? (
        <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="my-month">
          {[['Working days so far', report.workDays.length], ['Present', self.present + self.late + self.half], ['Late', self.late], ['Absent', self.absent]].map(([l, v]) => (
            <div key={l} className="rounded-xl border border-ink-100 bg-white p-4"><p className="text-2xl font-bold text-forest-950">{v}</p><p className="text-xs text-ink-500">{l} · me</p></div>
          ))}
        </div>
      ) : null}
      <div className="mb-3 flex items-center gap-2">
        <Link href={`/erp/attendance?month=${shift(month, -1)}`} className={btn.ghost} aria-label="Previous month"><ChevronLeft className="size-4" /></Link>
        <h2 className="min-w-40 text-center font-semibold">{label}</h2>
        {month < now.slice(0, 7) ? <Link href={`/erp/attendance?month=${shift(month, 1)}`} className={btn.ghost} aria-label="Next month"><ChevronRight className="size-4" /></Link> : <span className="w-9" />}
      </div>
      <AttendanceGrid days={report.days} workDays={report.workDays} people={report.people} offDays={rules.offDays} canEdit={head} today={now.slice(0, 10)} />
    </>
  );
}
