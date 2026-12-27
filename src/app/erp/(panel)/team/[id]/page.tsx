import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, MessageCircle, Navigation, Phone } from 'lucide-react';
import { can, requireUser } from '@/lib/server/auth';
import { query, queryOne } from '@/lib/db';
import { dhakaToday, dmy } from '@/lib/dates';
import { MyScore } from '@/components/admin/Scores';
import { scores } from '@/lib/server/performance';
import { activeStaff, ago, latestStatuses, workload, type StaffRow, type StatusRow } from '@/lib/server/team';
import { mapUrl } from '@/components/admin/StatusCard';
import { Avatar, NewTask, ProfileForm, StatusUpdater } from '@/components/admin/TeamAdmin';
import { presenceOf } from '@/components/admin/presence';
import { Chip, TASK_SELECT, TaskLine, type TaskRow } from '@/components/admin/team-ui';
import { Badge, Card, Empty, fmtDate } from '@/components/admin/ui';

export const metadata = { title: 'Team member' };
export const dynamic = 'force-dynamic';

export default async function MemberPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser(can.team);
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const u = await queryOne<StaffRow & { is_active: number }>('SELECT id, name, email, phone, job_title, avatar, role, last_login_at, is_active FROM users WHERE id = ?', [id]);
  if (!u || !u.is_active) notFound();
  const head = can.headTeam(me);
  const self = me.id === id;
  if (!head && !self) notFound(); // nobody sees a colleague's work
  const month = dhakaToday().slice(0, 7);
  const seeGps = head || self;
  const [history, open, done, enq, bk, activity, staff, load, latest, [score]] = await Promise.all([
    query<StatusRow>('SELECT s.*, t.title AS task_title FROM staff_status s LEFT JOIN tasks t ON t.id = s.task_id WHERE s.user_id = ? ORDER BY s.id DESC LIMIT 40', [id]).catch(() => []),
    query<TaskRow>(`${TASK_SELECT} WHERE t.assigned_to = ? AND t.status IN ('todo','in_progress','review') ORDER BY FIELD(t.priority,'urgent','high','normal','low'), t.due_date IS NULL, t.due_date`, [id]).catch(() => []),
    query<TaskRow>(`${TASK_SELECT} WHERE t.assigned_to = ? AND t.status = 'done' ORDER BY t.completed_at DESC LIMIT 10`, [id]).catch(() => []),
    query<{ id: number; reference: string; name: string; status: string; item_title: string | null }>("SELECT id, reference, name, status, item_title FROM enquiries WHERE assigned_to = ? AND status IN ('new','contacted','follow_up') ORDER BY id DESC LIMIT 20", [id]),
    query<{ id: number; invoice_no: string; name: string; status: string; check_in: string | null }>("SELECT id, invoice_no, name, status, check_in FROM bookings WHERE assigned_to = ? AND status IN ('pending','confirmed') ORDER BY check_in IS NULL, check_in LIMIT 20", [id]).catch(() => []),
    head || self ? query<{ action: string; entity: string | null; entity_id: string | null; created_at: string }>(`SELECT action, entity, entity_id, created_at FROM activity_logs WHERE user_id = ?${can.manageUsers(me) ? '' : " AND NOT (entity <=> 'user' AND action NOT IN ('login','login_pin','status'))"} ORDER BY id DESC LIMIT 15`, [id]) : Promise.resolve([]),
    activeStaff(), workload(), latestStatuses(),
    scores(`${month}-01`, dhakaToday(), id).catch(() => []),
  ]);
  const now = latest.get(id);
  const p = presenceOf(now?.presence);
  const l = load.get(id);
  const today = dhakaToday();
  const wa = (u.phone || '').replace(/\D/g, '').replace(/^0/, '880');
  const entityHref = (e: string | null, i: string | null) => !e || !i ? null : e === 'booking' ? `/erp/bookings/${i}` : e === 'enquiry' ? `/erp/enquiries/${i}` : e === 'task' ? `/erp/tasks/${i}` : null;

  return (
    <>
      {head ? <Link href="/erp/team" className="mb-4 inline-flex items-center gap-1 text-sm text-ink-500 hover:text-ink-900"><ArrowLeft className="size-4" />Team board</Link> : null}
      <section className="mb-6 flex flex-wrap items-center gap-5 rounded-2xl border border-ink-100 bg-white p-5" data-testid="member-head">
        <Avatar src={u.avatar} name={u.name} size="lg" />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold text-forest-950">{u.name}</h1>
          <p className="text-sm text-ink-500">{u.job_title || u.role.replace('_', ' ')} · last sign-in {ago(u.last_login_at)}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            {p ? <Chip tone={p.tone}>{p.l}</Chip> : <Chip tone="bg-ink-100 text-ink-500">No update yet</Chip>}
            {now?.location ? <span className="text-ink-700">{now.location}</span> : null}
            {seeGps && now?.lat && now?.lng ? <a href={mapUrl(now.lat, now.lng)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-river-800 hover:underline"><Navigation className="size-3" />Open map</a> : null}
            {now ? <span className="text-xs text-ink-500">updated {ago(now.created_at)}</span> : null}
          </div>
          {now?.note ? <p className="mt-1 text-ink-900">{now.note}</p> : null}
        </div>
        {u.phone && !self ? (
          <div className="flex gap-2">
            <a href={`tel:${u.phone}`} className="inline-flex items-center gap-1.5 rounded-md border border-ink-100 px-3 py-2 text-sm font-semibold"><Phone className="size-4" />Call</a>
            <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-md border border-ink-100 px-3 py-2 text-sm font-semibold"><MessageCircle className="size-4" />WhatsApp</a>
          </div>
        ) : null}
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          {score ? <MyScore s={score} title={self ? 'My results' : `Results of ${u.name}`} /> : null}
          {self ? <Card title="Update my status"><StatusUpdater last={now} tasks={open.map((t) => ({ id: t.id, title: t.title }))} /></Card> : null}
          <section id="tasks" className="scroll-mt-24">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-500">Open tasks ({open.length}{l?.overdue ? `, ${l.overdue} overdue` : ''})</h2>
              {can.assign(me) || self ? <NewTask users={staff.filter((s) => can.assign(me) || s.id === me.id).map((s) => ({ id: s.id, name: s.name }))} me={can.assign(me) ? id : me.id} canAssign={can.assign(me)} compact /> : null}
            </div>
            {open.length ? <ul className="overflow-hidden rounded-xl border border-ink-100 bg-white">{open.map((t) => <TaskLine key={t.id} t={t} today={today} showAssignee={false} canUpdate={self} me={me.id} head={head} />)}</ul> : <Empty>No open tasks.</Empty>}
          </section>
          <Card title="Status history">
            {history.length ? (
              <ol className="space-y-3" data-testid="status-history">
                {history.map((h) => {
                  const hp = presenceOf(h.presence);
                  return (
                    <li key={h.id} className="flex gap-3 text-sm">
                      <span className="w-28 shrink-0 text-xs text-ink-500">{fmtDate(h.created_at, true)}</span>
                      <span className="min-w-0">
                        <span className="font-semibold text-ink-900">{hp?.l}</span>{h.location ? ` · ${h.location}` : ''}
                        {seeGps && h.lat && h.lng ? <> · <a href={mapUrl(h.lat, h.lng)} target="_blank" rel="noopener noreferrer" className="text-river-800 underline">map</a></> : null}
                        {h.note ? <span className="block text-ink-700">{h.note}</span> : null}
                      </span>
                    </li>
                  );
                })}
              </ol>
            ) : <p className="text-sm text-ink-500">No status updates yet.</p>}
          </Card>
          {done.length ? <section><h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-500">Recently finished</h2><ul className="overflow-hidden rounded-xl border border-ink-100 bg-white">{done.map((t) => <TaskLine key={t.id} t={t} today={today} showAssignee={false} />)}</ul></section> : null}
        </div>
        <aside className="space-y-6">
          {self ? <Card title="My profile"><ProfileForm value={{ name: u.name, job_title: u.job_title, phone: u.phone, avatar: u.avatar }} /></Card> : null}
          <Card title={`Enquiries handling (${enq.length})`}>
            {enq.length ? <ul className="space-y-2 text-sm">{enq.map((e) => <li key={e.id} className="flex items-center justify-between gap-2"><Link href={`/erp/enquiries/${e.id}`} className="min-w-0 truncate text-forest-800 hover:underline">{e.reference} · {e.name}</Link><Badge value={e.status} /></li>)}</ul> : <p className="text-sm text-ink-500">None open.</p>}
          </Card>
          <Card title={`Bookings handling (${bk.length})`}>
            {bk.length ? <ul className="space-y-2 text-sm">{bk.map((b) => <li key={b.id} className="flex items-center justify-between gap-2"><Link href={`/erp/bookings/${b.id}`} className="min-w-0 truncate text-forest-800 hover:underline">{b.invoice_no} · {b.name}</Link><span className="shrink-0 text-xs text-ink-500">{dmy(b.check_in)}</span></li>)}</ul> : <p className="text-sm text-ink-500">None open.</p>}
          </Card>
          {activity.length ? (
            <Card title="Recent activity in the ERP">
              <ul className="space-y-1.5 text-xs text-ink-700">
                {activity.map((a, i) => { const h = entityHref(a.entity, a.entity_id); return <li key={i}><span className="text-ink-500">{fmtDate(a.created_at, true)}</span> · {a.action} {h ? <Link href={h} className="text-forest-800 underline">{a.entity} #{a.entity_id}</Link> : a.entity || ''}</li>; })}
              </ul>
            </Card>
          ) : null}
        </aside>
      </div>
    </>
  );
}
