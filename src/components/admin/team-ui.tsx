import { dmy } from '@/lib/dates';
import Link from 'next/link';
import { CalendarClock, Flag } from 'lucide-react';
import { cn } from '@/lib/cn';
import { TASK_AREAS, TASK_STATUS_LABEL } from '@/lib/tasks';
import { fmtDate } from './ui';
import { TaskUpdate } from './TeamAdmin';

export const PRIORITY_TONE: Record<string, string> = {
  urgent: 'bg-ember-600 text-white', high: 'bg-ember-50 text-ember-700', normal: 'bg-sand-200 text-ink-700', low: 'bg-ink-100 text-ink-500',
};
export const TASK_TONE: Record<string, string> = {
  todo: 'bg-sand-200 text-ink-700', in_progress: 'bg-river-100 text-river-800', review: 'bg-amber-100 text-amber-800', done: 'bg-forest-100 text-forest-800', cancelled: 'bg-ink-100 text-ink-500',
};
export const TASK_LABEL = TASK_STATUS_LABEL;

export function Chip({ tone, children }: { tone: string; children: React.ReactNode }) {
  return <span className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold', tone)}>{children}</span>;
}

export type TaskRow = { id: number; title: string; status: string; priority: string; due_date: string | null; assignee?: string | null; assigned_to?: number | null; creator?: string | null; created_by?: number | null; area?: string | null; fix_note?: string | null; link_type?: string | null; link_id?: number | null; link_label?: string | null; updated_at?: string; progress?: number; last_note?: string | null; last_note_at?: string | null; last_note_by?: string | null; notes?: number };

export function dueInfo(due: string | null, status: string, today: string) {
  if (!due) return null;
  const open = status === 'todo' || status === 'in_progress';
  const late = open && due < today;
  return { late, text: late ? `Overdue · ${dmy(due)}` : due === today && open ? 'Due today' : `Due ${dmy(due)}` };
}

/** One task line, used on the task list, team profiles and booking/enquiry pages. */
export function TaskLine({ t, today, showAssignee = true, canUpdate = false, me, head = false }: { t: TaskRow; today: string; showAssignee?: boolean; /** Shows "Give update" on the line. */ canUpdate?: boolean; me?: number; head?: boolean }) {
  const d = dueInfo(t.due_date, t.status, today);
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-ink-100 px-4 py-3 first:border-0 hover:bg-sand-100/40" data-testid="task-row">
      <Link href={`/erp/tasks/${t.id}`} className={cn('min-w-0 flex-1 font-semibold text-forest-900 hover:underline', (t.status === 'done' || t.status === 'cancelled') && 'text-ink-500 line-through decoration-ink-300')}>{t.title}</Link>
      {t.priority !== 'normal' ? <Chip tone={PRIORITY_TONE[t.priority]}><Flag className="size-3" />{t.priority}</Chip> : null}
      <Chip tone={TASK_TONE[t.status]}>{TASK_LABEL[t.status]}</Chip>
      {t.area && TASK_AREAS[t.area] ? <span className="text-xs text-ink-500">{TASK_AREAS[t.area]}</span> : null}
      {d ? <span className={cn('inline-flex items-center gap-1 text-xs', d.late ? 'font-semibold text-ember-700' : 'text-ink-500')}><CalendarClock className="size-3.5" />{d.text}</span> : null}
      {showAssignee ? <span className="w-full text-xs text-ink-500 sm:w-auto">{t.assignee ? `→ ${t.assignee}` : 'Unassigned'}{t.creator ? ` · by ${t.creator}` : ''}{t.link_label ? ` · ${t.link_label}` : ''}</span> : t.link_label ? <span className="text-xs text-ink-500">{t.link_label}</span> : null}
      {t.fix_note && t.status === 'in_progress' ? <p className="w-full rounded-lg bg-ember-50 px-3 py-2 text-sm text-ember-800"><b>Needs changes:</b> {t.fix_note}</p> : null}
      {Number(t.progress) || t.last_note ? (
        <div className="flex w-full items-start gap-3" data-testid="task-latest">
          <span className="mt-1.5 flex w-24 shrink-0 items-center gap-2" title={`${t.progress || 0}% done`}><span className="h-1.5 flex-1 overflow-hidden rounded-full bg-sand-200"><span className="block h-full rounded-full bg-forest-700" style={{ width: `${t.progress || 0}%` }} /></span><span className="text-xs font-semibold tabular-nums text-ink-700">{t.progress || 0}%</span></span>
          {t.last_note ? <p className="min-w-0 flex-1 text-sm text-ink-700"><span className="line-clamp-2">{t.last_note}</span><span className="text-xs text-ink-500">{t.last_note_by || 'System'} · {fmtDate(t.last_note_at, true)}{Number(t.notes) > 1 ? ` · ${t.notes} updates` : ''}</span></p> : null}
        </div>
      ) : null}
      {canUpdate && (t.status === 'todo' || t.status === 'in_progress') ? <div className="w-full"><TaskUpdate id={t.id} progress={Number(t.progress) || 0} compact handIn={!head && !!me && t.assigned_to === me && t.created_by !== me} /></div> : null}
    </li>
  );
}

export const TASK_SELECT = `SELECT t.*, a.name AS assignee, c.name AS creator,
  CASE t.link_type WHEN 'booking' THEN (SELECT CONCAT('Booking ', invoice_no) FROM bookings WHERE id = t.link_id)
                   WHEN 'enquiry' THEN (SELECT CONCAT('Enquiry ', reference) FROM enquiries WHERE id = t.link_id) END AS link_label,
  n.body AS last_note, n.created_at AS last_note_at, nu.name AS last_note_by,
  (SELECT COUNT(*) FROM task_comments WHERE task_id = t.id AND kind = 'comment') AS notes
  FROM tasks t LEFT JOIN users a ON a.id = t.assigned_to LEFT JOIN users c ON c.id = t.created_by
  LEFT JOIN task_comments n ON n.id = (SELECT MAX(id) FROM task_comments WHERE task_id = t.id AND kind = 'comment') LEFT JOIN users nu ON nu.id = n.user_id`;
