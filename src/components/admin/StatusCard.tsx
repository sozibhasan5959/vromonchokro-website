import Link from 'next/link';
import { Clock, MapPin, Navigation } from 'lucide-react';
import { Avatar } from './TeamAdmin';
import { presenceOf } from './presence';
import { Chip } from './team-ui';
import { cn } from '@/lib/cn';
import { ago, minutesSince, type StaffRow, type StatusRow } from '@/lib/server/team';

export const mapUrl = (lat: string | number, lng: string | number) => `https://www.google.com/maps?q=${lat},${lng}`;

/** One person on the team board: where they are, what they are doing, how much open work they hold. */
export function StatusCard({ u, s, load, showGps }: { u: StaffRow; s?: StatusRow; load?: { tasks: number; overdue: number; enquiries: number; bookings: number }; showGps: boolean }) {
  const p = presenceOf(s?.presence);
  const stale = !s || minutesSince(s.created_at) > 8 * 60;
  return (
    <li className="flex flex-col rounded-xl border border-ink-100 bg-white p-4" data-testid="team-card">
      <Link href={`/erp/team/${u.id}`} className="flex items-center gap-3">
        <Avatar src={u.avatar} name={u.name} />
        <span className="min-w-0">
          <span className="block truncate font-semibold text-forest-950 hover:underline">{u.name}</span>
          <span className="block truncate text-xs text-ink-500">{u.job_title || u.role.replace('_', ' ')}</span>
        </span>
      </Link>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {p ? <Chip tone={p.tone}>{p.l}</Chip> : <Chip tone="bg-ink-100 text-ink-500">No update yet</Chip>}
        {s?.location ? <span className="inline-flex min-w-0 items-center gap-1 text-sm text-ink-700"><MapPin className="size-3.5 shrink-0 text-ink-500" /><span className="truncate">{s.location}</span></span> : null}
        {showGps && s?.lat && s?.lng ? <a href={mapUrl(s.lat, s.lng)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-river-800 hover:underline"><Navigation className="size-3" />Map</a> : null}
      </div>
      {s?.note || s?.task_title ? <p className="mt-2 line-clamp-2 text-sm text-ink-900">{s.note || `Working on: ${s.task_title}`}</p> : null}
      <p className={cn('mt-2 inline-flex items-center gap-1 text-xs', stale ? 'font-semibold text-amber-700' : 'text-ink-500')}><Clock className="size-3" />{s ? `Updated ${ago(s.created_at)}` : `Last sign-in ${ago(u.last_login_at)}`}</p>
      <div className="mt-auto grid grid-cols-3 gap-1 border-t border-ink-100 pt-3 text-center text-xs text-ink-500">
        <Link href={`/erp/team/${u.id}#tasks`} className="rounded hover:bg-sand-100"><b className={cn('block text-base', load?.overdue ? 'text-ember-700' : 'text-forest-900')}>{load?.tasks || 0}</b>tasks{load?.overdue ? ` · ${load.overdue} late` : ''}</Link>
        <Link href={`/erp/enquiries?assigned=${u.id}`} className="rounded hover:bg-sand-100"><b className="block text-base text-forest-900">{load?.enquiries || 0}</b>enquiries</Link>
        <Link href={`/erp/bookings?staff=${u.id}`} className="rounded hover:bg-sand-100"><b className="block text-base text-forest-900">{load?.bookings || 0}</b>bookings</Link>
      </div>
    </li>
  );
}
