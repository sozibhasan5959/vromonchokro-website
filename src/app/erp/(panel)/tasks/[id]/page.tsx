import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { can, requireUser } from '@/lib/server/auth';
import { query, queryOne } from '@/lib/db';
import { dhakaToday } from '@/lib/dates';
import { activeStaff, ago } from '@/lib/server/team';
import { TASK_AREAS } from '@/lib/tasks';
import { TaskEditor, TaskNote, TaskReview, TaskStatus, TaskUpdate } from '@/components/admin/TeamAdmin';
import { Chip, PRIORITY_TONE, TASK_LABEL, TASK_SELECT, TASK_TONE, dueInfo, type TaskRow } from '@/components/admin/team-ui';
import { Card, fmtDate } from '@/components/admin/ui';

export const metadata = { title: 'Task' };

export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser(can.team);
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const t = await queryOne<TaskRow & Record<string, any>>(`${TASK_SELECT} WHERE t.id = ?`, [id]).catch(() => null);
  if (!t) notFound();
  const head = can.headTeam(me);
  const mine = t.assigned_to === me.id;
  const owner = head || t.created_by === me.id;
  const handIn = mine && !owner;
  if (!mine && !owner) notFound();
  const [notes, users] = await Promise.all([
    query<{ id: number; body: string; kind: string; progress: number | null; created_at: string; author: string | null }>('SELECT n.*, u.name AS author FROM task_comments n LEFT JOIN users u ON u.id = n.user_id WHERE n.task_id = ? ORDER BY n.id DESC', [id]),
    activeStaff(),
  ]);
  const d = dueInfo(t.due_date, t.status, dhakaToday());
  const linkHref = t.link_type === 'booking' ? `/erp/bookings/${t.link_id}` : t.link_type === 'enquiry' ? `/erp/enquiries/${t.link_id}` : null;
  return (
    <>
      <Link href="/erp/tasks" className="mb-4 inline-flex items-center gap-1 text-sm text-ink-500 hover:text-ink-900"><ArrowLeft className="size-4" />All tasks</Link>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-forest-950" data-testid="task-title">{t.title}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-ink-500">
          <Chip tone={TASK_TONE[t.status]}>{TASK_LABEL[t.status]}</Chip>
          <Chip tone={PRIORITY_TONE[t.priority]}>{t.priority}</Chip>
          {t.area && TASK_AREAS[t.area] ? <Chip tone="bg-forest-50 text-forest-800">{TASK_AREAS[t.area]}</Chip> : null}
          {d ? <span className={d.late ? 'font-semibold text-ember-700' : ''}>{d.text}</span> : null}
          <span>· for {t.assignee || 'nobody'} · given by {t.creator || '–'} {ago(t.created_at)}</span>
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          {t.status === 'review' && owner && !(mine && !head) ? <TaskReview id={id} name={t.assignee || 'The team member'} said={t.last_note?.startsWith('Handed in: ') ? t.last_note.slice(11) : null} /> : null}
          {t.status === 'review' && mine && !owner ? <p className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-ink-900" data-testid="waiting-check"><b>Handed in.</b> {t.creator || 'The manager'} checks it now. You get a message when it is approved or has to change.</p> : null}
          {t.fix_note && t.status !== 'done' && t.status !== 'review' ? <div className="rounded-xl border border-ember-600/40 bg-ember-50 p-4" data-testid="fix-this"><p className="font-semibold text-ember-800">Needs changes</p><p className="mt-1 whitespace-pre-line text-ink-900">{t.fix_note}</p></div> : null}
          {mine ? <Card title="Progress"><TaskStatus id={id} status={t.status} canChange handIn={handIn} />{t.status === 'todo' || t.status === 'in_progress' ? <div className="mt-5 border-t border-ink-100 pt-5"><TaskUpdate key={`${t.progress}`} id={id} progress={Number(t.progress) || 0} handIn={handIn} /></div> : null}</Card> : null}
          {owner && !mine && t.assigned_to ? <Card title={`Note to ${t.assignee}`}><TaskNote id={id} to={String(t.assignee || 'the team member')} />{t.status !== 'review' ? <div className="mt-4 border-t border-ink-100 pt-4"><TaskStatus id={id} status={t.status} canChange /></div> : null}</Card> : null}
          {t.details || linkHref ? (
            <Card title="Details">
              {t.details ? <p className="whitespace-pre-line text-ink-900">{t.details}</p> : null}
              {linkHref ? <p className="mt-3 text-sm">About: <Link href={linkHref} className="font-semibold text-forest-800 underline">{t.link_label || `${t.link_type} #${t.link_id}`}</Link></p> : null}
            </Card>
          ) : null}
          <Card title="Updates & history">
            <ol className="space-y-4" data-testid="task-notes">
              {notes.map((n) => (
                <li key={n.id} className={n.kind === 'comment' ? 'text-sm' : 'text-xs text-ink-500'}>
                  <p className="text-xs text-ink-500">{n.author || 'System'} · {fmtDate(n.created_at, true)}{n.progress !== null ? <b className="ml-2 rounded-full bg-forest-100 px-2 py-0.5 text-forest-800">{n.progress}%</b> : null}</p>
                  <p className={n.kind === 'comment' ? 'mt-1 whitespace-pre-line text-ink-900' : 'mt-0.5'}>{n.body}</p>
                </li>
              ))}
            </ol>
          </Card>
        </div>
        <aside className="space-y-6">
          {owner ? <Card title="Manage"><TaskEditor id={id} users={users.map((u) => ({ id: u.id, name: u.name }))} value={{ assigned_to: t.assigned_to ?? null, priority: t.priority, due_date: t.due_date, status: t.status, area: t.area ?? null }} canAssign={can.assign(me)} me={me.id} /></Card> : null}
          <Card title="Times">
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
              <dt className="text-ink-500">Given</dt><dd>{fmtDate(t.created_at, true)}</dd>
              <dt className="text-ink-500">Started</dt><dd>{fmtDate(t.started_at, true)}</dd>
              {t.submitted_at ? <><dt className="text-ink-500">Handed in</dt><dd>{fmtDate(t.submitted_at, true)}</dd></> : null}
              {Number(t.sent_back) ? <><dt className="text-ink-500">Sent back</dt><dd>{t.sent_back} time{Number(t.sent_back) > 1 ? 's' : ''}</dd></> : null}
              <dt className="text-ink-500">Finished</dt><dd>{fmtDate(t.completed_at, true)}</dd>
            </dl>
          </Card>
        </aside>
      </div>
    </>
  );
}
