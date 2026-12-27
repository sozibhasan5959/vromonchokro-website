'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ChevronDown, CircleHelp } from 'lucide-react';
import { cn } from '@/lib/cn';
import { helpFor } from '@/lib/erp-help';

/** What this page is for and how to use it, in Bengali. Closed until someone asks. */
export function PageHelp() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const h = helpFor(path);
  if (!h) return null;
  return (
    <div className={cn('print:hidden', open ? 'mb-6' : 'mb-1')} lang="bn" data-testid="page-help">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="ml-auto flex items-center gap-1.5 rounded-full px-2 py-1 text-sm font-semibold text-forest-800 hover:bg-sand-100"><CircleHelp className="size-4" />কীভাবে ব্যবহার করবেন<ChevronDown className={cn('size-4 transition', open && 'rotate-180')} /></button>
      {open ? (
        <div className="mt-2 rounded-xl border border-ink-100 bg-white p-5 text-[15px] leading-relaxed text-ink-900">
          <p className="font-semibold">{h.what}</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5">{h.steps.map((s) => <li key={s}>{s}</li>)}</ol>
          {h.tip ? <p className="mt-3 border-t border-ink-100 pt-3 text-ink-700">{h.tip}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
