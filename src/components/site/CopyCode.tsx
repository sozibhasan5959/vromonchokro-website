'use client';
import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { cn } from '@/lib/cn';

/** Dashed promo-code chip that copies the code. */
export function CopyCode({ code, copyLabel, copiedLabel, tone = 'light' }: { code: string; copyLabel: string; copiedLabel: string; tone?: 'light' | 'dark' }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" data-testid="copy-code" onClick={async () => { await navigator.clipboard?.writeText(code).catch(() => {}); setDone(true); setTimeout(() => setDone(false), 1800); }}
      className={cn('group inline-flex items-center gap-2 rounded-lg border-2 border-dashed px-3 py-1.5 font-mono text-sm font-bold tracking-wider transition',
        tone === 'dark' ? 'border-white/50 text-white hover:border-white' : 'border-ember-600/60 text-ember-700 hover:border-ember-600 hover:bg-ember-50')}
      aria-label={`${copyLabel}: ${code}`}>
      {code}
      <span className={cn('inline-flex items-center gap-1 font-sans text-xs font-semibold tracking-normal', tone === 'dark' ? 'text-white/80' : 'text-ink-500')}>
        {done ? <Check aria-hidden className="size-3.5" /> : <Copy aria-hidden className="size-3.5" />}{done ? copiedLabel : copyLabel}
      </span>
    </button>
  );
}
