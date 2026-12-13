'use client';

import { Children, useState } from 'react';
import { cn } from '@/lib/cn';

/**
 * Chip filter over server-rendered cards. `tags[n]` lists the chip keys card n belongs to.
 * Cards stay in the HTML (good for SEO and no-JS); filtering only hides them.
 */
export function PackageFilter({ chips, tags, allLabel, children }: { chips: { key: string; label: string }[]; tags: string[][]; allLabel: string; children: React.ReactNode }) {
  const [on, setOn] = useState('all');
  const items = Children.toArray(children);
  return (
    <>
      {chips.length > 1 ? (
        <div role="toolbar" aria-label="Filter" className="no-scrollbar -mx-5 mb-10 flex gap-2 overflow-x-auto px-5 md:mx-0 md:flex-wrap md:justify-center md:px-0">
          {[{ key: 'all', label: allLabel }, ...chips].map((c) => (
            <button
              key={c.key}
              type="button"
              aria-pressed={on === c.key}
              onClick={() => setOn(c.key)}
              className={cn(
                'shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition-colors',
                on === c.key ? 'border-forest-700 bg-forest-700 text-white shadow-sm' : 'border-sand-200 bg-white text-ink-700 hover:border-forest-600 hover:text-forest-700',
              )}
            >
              {c.label}
            </button>
          ))}
        </div>
      ) : null}
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((child, n) => (
          <div key={n} hidden={on !== 'all' && !tags[n]?.includes(on)} className="h-full min-w-0">{child}</div>
        ))}
      </div>
    </>
  );
}
