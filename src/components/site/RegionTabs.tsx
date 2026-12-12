'use client';

import { useState } from 'react';
import { cn } from '@/lib/cn';

/** Chip filter over server-rendered groups (no refetch): All / Bangladesh / International. */
export function RegionTabs({ tabs, label }: { tabs: { key: string; label: string; count: string; content: React.ReactNode }[]; label: string }) {
  const [active, setActive] = useState(tabs[0]?.key);
  return (
    <>
      <div className="container-x">
        <div role="tablist" aria-label={label} className="no-scrollbar -mt-2 mb-8 flex gap-2 overflow-x-auto">
          {tabs.map((tb) => (
            <button
              key={tb.key}
              type="button"
              role="tab"
              aria-selected={active === tb.key}
              onClick={() => setActive(tb.key)}
              className={cn(
                'flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition-colors',
                active === tb.key ? 'border-forest-800 bg-forest-800 text-white' : 'border-sand-300 bg-white text-forest-900 hover:border-forest-700',
              )}
            >
              {tb.label}
              <span className={cn('rounded-full px-1.5 text-xs', active === tb.key ? 'bg-white/15' : 'bg-sand-100 text-ink-500')}>{tb.count}</span>
            </button>
          ))}
        </div>
      </div>
      {tabs.map((tb) => (
        <div key={tb.key} role="tabpanel" hidden={active !== tb.key}>{tb.content}</div>
      ))}
    </>
  );
}
