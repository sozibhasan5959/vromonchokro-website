'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { CalendarDays, MapPin, Search, Users } from 'lucide-react';
import { lp, type Locale } from '@/lib/i18n';

type Props = {
  locale: Locale;
  suggestions: string[];
  labels: { where: string; wherePh: string; when: string; travellers: string; search: string };
  initial?: { q?: string; date?: string; pax?: string };
  floating?: boolean;
};

/** Booking-first search: destination, date and party size carry through to results and the enquiry form. */
export function SearchDock({ locale, suggestions, labels, initial, floating = true }: Props) {
  const router = useRouter();
  const id = 'sd';
  const [q, setQ] = useState(initial?.q || '');
  const [date, setDate] = useState(initial?.date || '');
  const [pax, setPax] = useState(initial?.pax || '2');
  const today = new Date().toISOString().slice(0, 10);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const p = new URLSearchParams();
    if (q.trim()) p.set('q', q.trim());
    if (date) p.set('date', date);
    if (pax) p.set('pax', pax);
    router.push(`${lp(locale, '/search')}?${p.toString()}`);
  }

  const field = 'flex min-w-0 flex-1 items-center gap-3 px-4 py-3 md:py-0';
  return (
    <form
      role="search"
      onSubmit={submit}
      className={
        floating
          ? 'container-x relative z-10 pb-6 md:absolute md:inset-x-0 md:bottom-0 md:translate-y-1/2 md:pb-0'
          : ''
      }
    >
      <div className="flex flex-col divide-y divide-sand-200 overflow-hidden rounded-[var(--radius-card)] bg-white text-ink-900 shadow-[0_20px_50px_-20px_rgb(7_31_23/0.45)] md:h-20 md:flex-row md:divide-x md:divide-y-0">
        <label htmlFor={`${id}-q`} className={`${field} md:flex-[1.6]`}>
          <MapPin aria-hidden className="size-5 shrink-0 text-forest-700" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-xs font-semibold text-ink-500">{labels.where}</span>
            <input id={`${id}-q`} list={`${id}-list`} value={q} onChange={(e) => setQ(e.target.value)} placeholder={labels.wherePh} className="w-full bg-transparent text-base outline-none placeholder:text-ink-300" autoComplete="off" />
            <datalist id={`${id}-list`}>{suggestions.map((s) => <option key={s} value={s} />)}</datalist>
          </span>
        </label>
        <label htmlFor={`${id}-d`} className={field}>
          <CalendarDays aria-hidden className="size-5 shrink-0 text-forest-700" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-xs font-semibold text-ink-500">{labels.when}</span>
            <input id={`${id}-d`} type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} className="w-full bg-transparent text-base outline-none" />
          </span>
        </label>
        <label htmlFor={`${id}-p`} className={field}>
          <Users aria-hidden className="size-5 shrink-0 text-forest-700" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-xs font-semibold text-ink-500">{labels.travellers}</span>
            <select id={`${id}-p`} value={pax} onChange={(e) => setPax(e.target.value)} className="w-full bg-transparent text-base outline-none">
              {Array.from({ length: 20 }, (_, n) => n + 1).map((n) => <option key={n} value={n}>{locale === 'bn' ? n.toLocaleString('bn-BD') : n}</option>)}
            </select>
          </span>
        </label>
        <div className="p-2">
          <button type="submit" className="flex h-12 w-full items-center justify-center gap-2 rounded-md bg-ember-600 px-7 font-semibold text-white transition-colors hover:bg-ember-700 md:h-full">
            <Search aria-hidden className="size-5" />
            {labels.search}
          </button>
        </div>
      </div>
    </form>
  );
}
