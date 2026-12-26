import { dmy } from '@/lib/dates';
import Link from 'next/link';
import { CalendarClock, Flag } from 'lucide-react';
import { cn } from '@/lib/cn';

export const PRIORITY_TONE: Record<string, string> = {
  urgent: 'bg-ember-600 text-white', high: 'bg-ember-50 text-ember-700', normal: 'bg-sand-200 text-ink-700', low: 'bg-ink-100 text-ink-500',
};
export const TASK_TONE: Record<string, string> = {
  todo: 'bg-sand-200 text-ink-700', in_progress: 'bg-river-100 text-river-800', done: 'bg-forest-100 text-forest-800', cancelled: 'bg-ink-100 text-ink-500',
};
export const TASK_LABEL: Record<string, string> = { todo: 'To do', in_progress: 'In progress', done: 'Done', cancelled: 'Cancelled' };

export function Chip({ tone, children }: { tone: string; children: React.ReactNode }) {
  return <span className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold', tone)}>{children}</span>;
}

export type TaskRow = { id: number; title: string; status: string; priority: string; due_date: string | null; assignee?: string | null; assigned_to?: number | null; creator?: string | null; link_type?: string | null; link_id?: number | null; link_label?: string | null; updated_at?: string };

export function dueInfo(due: string | null, status: string, today: string) {
  if (!due) return null;
  const open = status === 'todo' || status === 'in_progress';
  const late = open && due < today;
  return { late, text: late ? `Overdue · ${dmy(due)}` : due === today && open ? 'Due today' : `Due ${dmy(due)}` };
}

/** One task line, used on the task list, team profiles and booking/enquiry pages. */
export function TaskLine({ t, today, showAssignee = true }: { t: TaskRow; today: string; showAssignee?: boolean }) {
  const d = dueInfo(t.due_date, t.status, today);
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-ink-100 px-4 py-3 first:border-0 hover:bg-sand-100/40" data-testid="task-row">
      <Link href={`/erp/tasks/${t.id}`} className={cn('min-w-0 flex-1 font-semibold text-forest-900 hover:underline', (t.status === 'done' || t.status === 'cancelled') && 'text-ink-500 line-through decoration-ink-300')}>{t.title}</Link>
      {t.priority !== 'normal' ? <Chip tone={PRIORITY_TONE[t.priority]}><Flag className="size-3" />{t.priority}</Chip> : null}
      <Chip tone={TASK_TONE[t.status]}>{TASK_LABEL[t.status]}</Chip>
      {d ? <span className={cn('inline-flex items-center gap-1 text-xs', d.late ? 'font-semibold text-ember-700' : 'text-ink-500')}><CalendarClock className="size-3.5" />{d.text}</span> : null}
      {showAssignee ? <span className="w-full text-xs text-ink-500 sm:w-auto">{t.assignee ? `→ ${t.assignee}` : 'Unassigned'}{t.creator ? ` · by ${t.creator}` : ''}{t.link_label ? ` · ${t.link_label}` : ''}</span> : t.link_label ? <span className="text-xs text-ink-500">{t.link_label}</span> : null}
    </li>
  );
}

export const TASK_SELECT = `SELECT t.*, a.name AS assignee, c.name AS creator,
  CASE t.link_type WHEN 'booking' THEN (SELECT CONCAT('Booking ', invoice_no) FROM bookings WHERE id = t.link_id)
                   WHEN 'enquiry' THEN (SELECT CONCAT('Enquiry ', reference) FROM enquiries WHERE id = t.link_id) END AS link_label
  FROM tasks t LEFT JOIN users a ON a.id = t.assigned_to LEFT JOIN users c ON c.id = t.created_by`;
