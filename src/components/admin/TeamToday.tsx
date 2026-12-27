import Link from 'next/link';
import { query } from '@/lib/db';
import { can, type SessionUser } from '@/lib/server/auth';
import { dhakaToday, dmy } from '@/lib/dates';
import { StayButtons } from './BookingDesk';
import { Badge } from './ui';
import { activeStaff, ago, attendanceToday, dayState, latestStatuses } from '@/lib/server/team';
import { Avatar } from './TeamAdmin';
import { presenceOf } from './presence';
import { Chip, TASK_SELECT, TaskLine, type TaskRow } from './team-ui';

type MyBooking = { id: number; invoice_no: string; name: string; phone: string; item: string | null; check_in: string | null; status: string; checked_in_at: string | null; checked_out_at: string | null; total: string; paid_amount: string; only_out: number };

/** Dashboard strip: my status and open tasks; for the head team, everyone's live status. */
export async function TeamToday({ me }: { me: SessionUser }) {
  const head = can.headTeam(me);
  const [bookings, enquiries, tasks, status, staff, att] = await Promise.all([
    query<MyBooking>(`SELECT id, invoice_no, name, phone, COALESCE(item_title, destination) AS item, check_in, status, checked_in_at, checked_out_at, total, paid_amount, (checkout_staff = ? AND NOT (assigned_to <=> ?)) AS only_out FROM bookings WHERE (assigned_to = ? OR checkout_staff = ?) AND status IN ('pending','confirmed') AND awaiting_payment = 0 ORDER BY check_in IS NULL, check_in LIMIT 12`, [me.id, me.id, me.id, me.id]).catch(() => []),
    query<{ id: number; reference: string; name: string; phone: string; item: string | null; status: string }>("SELECT id, reference, name, phone, COALESCE(item_title, destination, kind) AS item, status FROM enquiries WHERE assigned_to = ? AND status IN ('new','contacted','follow_up') ORDER BY id DESC LIMIT 8", [me.id]).catch(() => []),
    query<TaskRow>(`${TASK_SELECT} WHERE t.assigned_to = ? AND t.status IN ('todo','in_progress') ORDER BY FIELD(t.priority,'urgent','high','normal','low'), t.due_date IS NULL, t.due_date LIMIT 6`, [me.id]).catch(() => null),
    latestStatuses(),
    head ? activeStaff() : Promise.resolve([]),
    attendanceToday(dhakaToday()),
  ]);
  if (tasks === null) return null;
  const mine = status.get(me.id);
  const my = dayState(dhakaToday(), mine, att.get(me.id));
  const p = presenceOf(my.presence);
  return (
    <section className={`mb-6 grid gap-6 ${head ? 'xl:grid-cols-2' : ''}`} data-testid="team-today">
      <div className="min-w-0 rounded-xl border border-ink-100 bg-white p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-500">My work</h2>
          <span className="flex items-center gap-2 text-sm">{p ? <Chip tone={p.tone}>{my.label}</Chip> : <span className="text-ink-500">{my.label}</span>}<Link href={can.use('team')(me) ? '/erp/team' : `/erp/team/${me.id}`} className="font-semibold text-forest-800 underline">Update status</Link></span>
        </div>
        {tasks.length ? <ul className="-mx-5 border-t border-ink-100">{tasks.map((t) => <TaskLine key={t.id} t={t} today={dhakaToday()} showAssignee={false} canUpdate />)}</ul> : <p className="text-sm text-ink-500">No open tasks. <Link href="/erp/tasks" className="text-forest-800 underline">See tasks</Link></p>}
        {bookings.length ? (
          <div className="mt-5" data-testid="my-bookings">
            <h3 className="mb-1 text-sm font-semibold text-forest-950">Bookings given to me ({bookings.length})</h3>
            <ul className="-mx-5 border-t border-ink-100">
              {bookings.map((b) => {
                const due = Number(b.total) - Number(b.paid_amount);
                const title = <><span className="font-semibold text-forest-900">{b.name}</span> <span className="text-ink-700">{b.item}</span></>;
                return (
                  <li key={b.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-ink-100 px-5 py-3 text-sm last:border-0">
                    <div className="min-w-0 flex-1">{can.manageBookings(me) ? <Link href={`/erp/bookings/${b.id}`} className="hover:underline">{title}</Link> : <span>{title}</span>}
                      <p className="text-xs text-ink-500"><span className="font-mono">{b.invoice_no}</span> · <a href={`tel:${b.phone}`} className="underline">{b.phone}</a>{b.check_in ? ` · ${dmy(b.check_in)}` : ''}{due > 0 ? <b className="text-ember-700"> · due ৳{due.toLocaleString('en-IN')}</b> : ''}{Number(b.only_out) ? ' · check-out only' : ''}</p></div>
                    <StayButtons b={b} small />
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
        {enquiries.length ? (
          <div className="mt-5" data-testid="my-enquiries">
            <h3 className="mb-1 text-sm font-semibold text-forest-950">Enquiries given to me ({enquiries.length})</h3>
            <ul className="-mx-5 border-t border-ink-100">
              {enquiries.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center gap-3 border-b border-ink-100 px-5 py-2.5 text-sm last:border-0">
                  <div className="min-w-0 flex-1">{can.manageEnquiries(me) ? <Link href={`/erp/enquiries/${e.id}`} className="font-semibold text-forest-900 hover:underline">{e.name}</Link> : <span className="font-semibold text-forest-900">{e.name}</span>} <span className="text-ink-700">{e.item}</span><p className="text-xs text-ink-500">{e.reference} · <a href={`tel:${e.phone}`} className="underline">{e.phone}</a></p></div>
                  <Badge value={e.status} />
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
      {head ? (
        <div className="min-w-0 rounded-xl border border-ink-100 bg-white p-5">
          <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold uppercase tracking-wide text-ink-500">Team right now</h2><Link href="/erp/team" className="text-sm font-semibold text-forest-800 underline">Team board</Link></div>
          <ul className="space-y-2.5">
            {staff.map((u) => {
              const s = status.get(u.id);
              const st = dayState(dhakaToday(), s, att.get(u.id));
              const sp = presenceOf(st.presence);
              return (
                <li key={u.id} className="flex items-center gap-3 text-sm">
                  <Avatar src={u.avatar} name={u.name} size="sm" />
                  <Link href={`/erp/team/${u.id}`} className="min-w-0 flex-1 truncate font-semibold text-ink-900 hover:underline sm:w-28 sm:flex-none">{u.name}</Link>
                  <Chip tone={sp?.tone || 'bg-ink-100 text-ink-500'}>{st.label}</Chip>
                  <span className="hidden min-w-0 flex-1 truncate text-ink-700 sm:block">{st.fresh ? s?.note || s?.location || '' : ''}</span>
                  <span className="hidden shrink-0 text-xs text-ink-500 sm:inline">{s ? ago(s.created_at) : ''}</span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
