'use client';

import { useId, useRef, useState } from 'react';
import { Check, PencilLine, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { inputCls } from './ui';

export type PickOption = { key: string; label: string; price?: number | null };

/** One box for what is booked: pick a saved package from the list, or type anything (any resort, visa, houseboat, tour…). */
export function PackagePicker({ options, item, text, onChange, placeholder }: { options: PickOption[]; item: string; text: string; onChange: (item: string, text: string) => void; placeholder: string }) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(-1);
  const listId = useId();
  const box = useRef<HTMLDivElement>(null);
  const q = item ? '' : text.trim().toLowerCase();
  const found = options.filter((o) => !q || q.split(/\s+/).every((w) => o.label.toLowerCase().includes(w))).slice(0, 60);
  const choose = (o: PickOption) => { onChange(o.key, o.label); setOpen(false); setAt(-1); };

  return (
    <div ref={box} className="relative" onBlur={(e) => { if (!box.current?.contains(e.relatedTarget as Node)) setOpen(false); }}>
      <input role="combobox" aria-label="Package" aria-expanded={open} aria-controls={listId} aria-autocomplete="list" aria-activedescendant={at >= 0 ? `${listId}-${at}` : undefined}
        value={text} required maxLength={200} autoComplete="off" placeholder={placeholder} className={cn(inputCls, 'pr-9')}
        onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
        onChange={(e) => { onChange('', e.target.value); setOpen(true); setAt(-1); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setOpen(true); setAt((i) => Math.max(-1, Math.min(found.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))); }
          else if (e.key === 'Enter' && open) { e.preventDefault(); if (at >= 0 && found[at]) choose(found[at]); else setOpen(false); }
          else if (e.key === 'Escape') setOpen(false);
        }} />
      {text ? <button type="button" aria-label="Clear package" onClick={() => onChange('', '')} className="absolute right-1.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded text-ink-500 hover:bg-sand-100"><X className="size-4" /></button> : null}
      {open && (found.length || q) ? (
        <ul id={listId} role="listbox" className="absolute inset-x-0 top-full z-30 mt-1 max-h-72 overflow-auto rounded-xl border border-ink-100 bg-white p-1 shadow-xl">
          {q ? (
            <li><button type="button" tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen(false)} className="flex w-full items-center gap-2 rounded-lg bg-forest-50 px-3 py-2 text-left text-sm font-semibold text-forest-900" data-testid="use-typed"><PencilLine className="size-4 shrink-0" /><span className="truncate">Use “{text.trim()}” as typed</span></button></li>
          ) : null}
          {found.map((o, i) => (
            <li key={o.key} id={`${listId}-${i}`} role="option" aria-selected={o.key === item} data-key={o.key} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(o)}
              className={cn('flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm', i === at || o.key === item ? 'bg-sand-100' : 'hover:bg-sand-100')}>
              <span className="flex min-w-0 items-center gap-2">{o.key === item ? <Check className="size-4 shrink-0 text-forest-700" /> : null}<span className="truncate">{o.label}</span></span>
              {o.price ? <span className="shrink-0 tabular-nums text-ink-500">৳{Math.round(o.price).toLocaleString('en-IN')}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** Optional payment screenshot in ERP forms. */
export function ShotInput({ file, onFile }: { file: File | null; onFile: (f: File | null) => void }) {
  return (
    <label className="block text-sm"><span className="mb-1 block font-medium text-ink-700">Screenshot / slip (optional)</span>
      <span className={cn(inputCls, 'flex cursor-pointer items-center justify-between gap-2')}><span className={cn('truncate', !file && 'text-ink-500')}>{file ? file.name : 'Choose a photo or PDF'}</span>
        {file ? <button type="button" aria-label="Remove screenshot" onClick={(e) => { e.preventDefault(); onFile(null); }}><X className="size-4 text-ink-500" /></button> : null}</span>
      <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => { onFile(e.target.files?.[0] || null); e.target.value = ''; }} />
    </label>
  );
}
