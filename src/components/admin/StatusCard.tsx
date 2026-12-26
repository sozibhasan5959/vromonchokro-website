import Link from 'next/link';
import { ClipboardList, Clock, MapPin, MessageCircle, Navigation, Phone, Plus } from 'lucide-react';
import { Avatar } from './TeamAdmin';
import { presenceOf } from './presence';
import { Chip } from './team-ui';
import { cn } from '@/lib/cn';
import { dmy } from '@/lib/dates';
import { ago, type DayState, type StaffRow, type StatusRow } from '@/lib/server/team';

export const mapUrl = (lat: string | number, lng: string | number) => `https://www.google.com/maps?q=${lat},${lng}`;

type Load = { tasks: number; overdue: number; enquiries: number; bookings: number };
type Task = { id: number; title: string; status: string; due_date: string | null };
const RAIL = { working: 'before:bg-emerald-500', away: 'before:bg-amber-400', out: 'before:bg-ink-300' };
const DOT = { working: 'bg-emerald-500', away: 'bg-amber-400', out: 'bg-ink-300' };

/** One person on the team board: are they in today, where, on what, and how to reach them. */
export function StatusCard({ u, s, st, load, tasks = [], today, showGps, canAssign, isMe }: { u: StaffRow; s?: StatusRow; st: DayState; load?: Load; tasks?: Task[]; today: string; showGps: boolean; canAssign: boolean; isMe: boolean }) {
  const p = presenceOf(st.presence);
  const tel = (u.phone || '').replace(/[^\d+]/g, '');
  const wa = tel.replace(/^\+/, '').replace(/^0/, '880');
  const now = s ? s.note || (s.task_title ? `Working on: ${s.task_title}` : '') : '';
  const act = 'inline-flex size-9 items-center justify-center rounded-full border border-ink-100 text-forest-800 hover:border-forest-600 hover:bg-forest-50';
  return (
    <li className={cn('relative flex flex-col overflow-hidden rounded-xl border border-ink-100 bg-white p-4 pl-5 before:absolute before:inset-y-0 before:left-0 before:w-1', RAIL[st.group])} data-testid="team-card" data-group={st.group}>
      <div className="flex items-start justify-between gap-2">
        <Link href={`/erp/team/${u.id}`} className="flex min-w-0 items-center gap-3">
          <span className="relative shrink-0"><Avatar src={u.avatar} name={u.name} /><span aria-hidden className={cn('absolute bottom-0 right-0 size-3.5 rounded-full ring-2 ring-white', DOT[st.group])} /></span>
          <span className="min-w-0">
            <span className="block truncate font-semibold text-forest-950 hover:underline">{u.name}{isMe ? <span className="ml-1.5 text-xs font-normal text-ink-500">(you)</span> : null}</span>
            <span className="block truncate text-xs capitalize text-ink-500">{u.job_title || u.role.replace('_', ' ')}</span>
          </span>
        </Link>
        {tel && !isMe ? (
          <span className="flex shrink-0 gap-1.5">
            <a href={`tel:${tel}`} className={act} aria-label={`Call ${u.name}`} title="Call"><Phone className="size-4" /></a>
            <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className={act} aria-label={`WhatsApp ${u.name}`} title="WhatsApp"><MessageCircle className="size-4" /></a>
          </span>
        ) : null}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <Chip tone={p?.tone || 'bg-ink-100 text-ink-700'}>{st.label}</Chip>
        {st.since ? <span className="inline-flex items-center gap-1 text-xs text-ink-700"><Clock className="size-3 text-ink-500" />{st.since}</span> : null}
        {st.fresh && s?.location ? <span className="inline-flex min-w-0 items-center gap-1 text-sm text-ink-700"><MapPin className="size-3.5 shrink-0 text-ink-500" /><span className="truncate">{s.location}</span></span> : null}
        {st.fresh && showGps && s?.lat && s?.lng ? <a href={mapUrl(s.lat, s.lng)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-river-800 hover:underline"><Navigation className="size-3" />Map</a> : null}
      </div>
      {now ? <p className={cn('mt-2 line-clamp-2 text-sm', st.fresh ? 'text-ink-900' : 'text-ink-500')}>{now} <span className="whitespace-nowrap text-xs text-ink-500">· {ago(s!.created_at)}</span></p> : null}

      {tasks.length ? (
        <ul className="mt-3 space-y-1.5" data-testid="card-tasks">
          {tasks.slice(0, 3).map((t) => {
            const late = !!t.due_date && t.due_date < today;
            return (
              <li key={t.id} className="flex items-start gap-2 text-sm">
                <span aria-hidden className={cn('mt-1.5 size-2 shrink-0 rounded-full', t.status === 'in_progress' ? 'bg-emerald-500' : late ? 'bg-ember-600' : 'bg-ink-300')} />
                <Link href={`/erp/tasks/${t.id}`} className="min-w-0 flex-1 truncate text-ink-900 hover:underline" title={t.title}>{t.title}</Link>
                {t.due_date ? <span className={cn('shrink-0 text-xs', late ? 'font-semibold text-ember-700' : 'text-ink-500')}>{late ? 'late' : dmy(t.due_date).slice(0, 5)}</span> : null}
              </li>
            );
          })}
          {tasks.length > 3 ? <li><Link href={`/erp/team/${u.id}#tasks`} className="text-xs font-semibold text-forest-800 hover:underline">+{tasks.length - 3} more</Link></li> : null}
        </ul>
      ) : <p className="mt-3 flex items-center gap-1.5 text-sm text-ink-500"><ClipboardList className="size-4" />No task in hand</p>}

      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4 text-xs text-ink-700">
        <span className="flex flex-wrap gap-x-3">
          <Link href={`/erp/enquiries?assigned=${u.id}`} className="hover:underline"><b className="text-forest-900">{load?.enquiries || 0}</b> enquiries</Link>
          <Link href={`/erp/bookings?staff=${u.id}`} className="hover:underline"><b className="text-forest-900">{load?.bookings || 0}</b> bookings</Link>
          {load?.overdue ? <Link href={`/erp/team/${u.id}#tasks`} className="font-semibold text-ember-700 hover:underline">{load.overdue} late</Link> : null}
        </span>
        {canAssign || isMe ? <Link href={`/erp/tasks?for=${u.id}`} className="inline-flex items-center gap-1 rounded-full bg-forest-50 px-3 py-1.5 font-semibold text-forest-900 hover:bg-forest-100"><Plus className="size-3.5" />{isMe ? 'Add task' : 'Give task'}</Link> : null}
      </div>
    </li>
  );
}
