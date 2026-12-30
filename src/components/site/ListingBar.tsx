'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { ArrowUpDown, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';

/** The order of the list, in one dropdown. Choosing goes to the same page with ?sort=… */
export function SortSelect({ label, value, options, basePath }: { label: string; value: string; options: { v: string; label: string }[]; basePath: string }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  return (
    <label className={cn('relative inline-flex items-center gap-2 rounded-full border border-sand-300 bg-white pl-4 text-sm font-semibold text-forest-950 focus-within:border-forest-700 hover:border-forest-700', busy && 'opacity-60')}>
      <ArrowUpDown aria-hidden className="size-4 text-ink-500" />
      <span className="sr-only">{label}</span>
      <select data-testid="tour-sort" value={value} onChange={(e) => { const v = e.target.value; start(() => router.push(`${basePath}${v ? `?sort=${v}` : ''}`, { scroll: false })); }}
        className="h-10 cursor-pointer appearance-none bg-transparent pr-10 outline-none">
        {options.map((o) => <option key={o.v} value={o.v}>{o.label}</option>)}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute right-3.5 size-4 text-ink-500" />
    </label>
  );
}
