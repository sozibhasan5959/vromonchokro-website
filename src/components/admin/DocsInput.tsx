'use client';

import { useState } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, ListPlus, Pencil, Plus, Trash2 } from 'lucide-react';
import { cn } from '@/lib/cn';
import { DOC_GROUP_LABEL, DOC_GROUPS, DOC_LIBRARY, docsFromText, groupOf, isOff, sameDoc, type DocRow } from '@/lib/doc-library';
import { btn, inputCls } from './ui';

const EMPTY: DocRow = { label_bn: '', label_en: '', note_bn: '', note_en: '', required: 'yes', for: 'all', show: 'yes' };

/** The papers this visa or tour needs: a ready list switched on and off with the eye, plus the team's own items. */
export function DocsInput({ value, onChange, written }: { value: DocRow[]; onChange: (v: DocRow[]) => void; /** The free-text list of the same visa, to read papers from. */ written?: { bn: string; en: string } }) {
  const [edit, setEdit] = useState<number | null>(null);
  const [note, setNote] = useState('');
  // Stays as the person left it: it must not fold away after the first click.
  const [list, setList] = useState(!value.length);
  const rows = value;
  const shown = rows.filter((r) => !isOff(r.show)).length;
  const patch = (i: number, p: Partial<DocRow>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const move = (i: number, by: number) => { const n = [...rows]; [n[i], n[i + by]] = [n[i + by], n[i]]; onChange(n); setEdit(null); };
  const ready = DOC_LIBRARY.filter((d) => !rows.some((r) => sameDoc(r, d)));
  const eye = (on: boolean) => cn('grid size-9 shrink-0 place-items-center rounded-full ring-1 transition', on ? 'bg-forest-800 text-white ring-forest-800' : 'bg-white text-ink-500 ring-ink-100 hover:text-forest-800 hover:ring-forest-700');
  function take() {
    const found = docsFromText(written?.bn || '', written?.en || '').filter((d) => !rows.some((r) => sameDoc(r, d)));
    onChange([...rows, ...found]);
    setNote(found.length ? `${found.length} papers added from the written list. Check them, then save.` : 'Nothing new was found in the written list.');
  }
  return (
    <div className="space-y-4" data-testid="docs-input">
      <p className="text-sm text-ink-700">{shown ? `${shown} papers are asked for.` : 'No papers are asked for yet.'} Press the eye to show or hide a paper for this item.</p>
      {rows.length ? (
        <ul className="divide-y divide-ink-100 rounded-xl border border-ink-100 bg-white">
          {rows.map((r, i) => {
            const on = !isOff(r.show); const need = !isOff(r.required); const open = edit === i;
            const name = r.label_en || r.label_bn || 'New item';
            return (
              <li key={i} className={cn('p-3', !on && 'bg-sand-100/60')} data-doc-row={name}>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" className={eye(on)} aria-pressed={on} aria-label={`${on ? 'Hide' : 'Show'} ${name}`} onClick={() => patch(i, { show: on ? 'no' : 'yes' })}>{on ? <Eye className="size-4" /> : <EyeOff className="size-4" />}</button>
                  <span className={cn('min-w-40 flex-1', !on && 'opacity-50')}><b className="block text-sm font-semibold text-ink-900">{name}</b>{r.label_bn && r.label_en ? <span className="block text-sm text-ink-500">{r.label_bn}</span> : null}</span>
                  <select aria-label={`Who needs ${name}`} value={groupOf(r.for)} onChange={(e) => patch(i, { for: e.target.value })} className={cn(inputCls, 'w-auto! py-1.5 text-sm')}>{DOC_GROUPS.map((g) => <option key={g} value={g}>{DOC_GROUP_LABEL[g].en}</option>)}</select>
                  <button type="button" aria-pressed={need} onClick={() => patch(i, { required: need ? 'no' : 'yes' })} className={cn('min-w-22 rounded-full px-3 py-1.5 text-xs font-bold ring-1', need ? 'bg-ember-50 text-ember-700 ring-ember-600/30' : 'bg-white text-ink-500 ring-ink-100')}>{need ? 'Required' : 'Optional'}</button>
                  <button type="button" className={btn.ghost} aria-expanded={open} aria-label={`Edit ${name}`} onClick={() => setEdit(open ? null : i)}><Pencil className="size-4" /></button>
                </div>
                {open ? (
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {([['label_en', 'Paper (English)'], ['label_bn', 'Paper (বাংলা)'], ['note_en', 'Hint (English)'], ['note_bn', 'Hint (বাংলা)']] as const).map(([k, l]) => <label key={k} className="block text-xs font-medium text-ink-700">{l}<input value={r[k] || ''} maxLength={k.startsWith('label') ? 190 : 300} onChange={(e) => patch(i, { [k]: e.target.value })} className={cn(inputCls, 'mt-1')} /></label>)}
                    <div className="flex gap-1 sm:col-span-2">
                      <button type="button" className={btn.ghost} disabled={!i} aria-label="Move up" onClick={() => move(i, -1)}><ArrowUp className="size-4" /></button>
                      <button type="button" className={btn.ghost} disabled={i === rows.length - 1} aria-label="Move down" onClick={() => move(i, 1)}><ArrowDown className="size-4" /></button>
                      <button type="button" className={cn(btn.ghost, 'ml-auto text-ember-700')} onClick={() => { onChange(rows.filter((_, j) => j !== i)); setEdit(null); }}><Trash2 className="size-4" />Remove</button>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btn.secondary} onClick={() => { onChange([...rows, { ...EMPTY }]); setEdit(rows.length); }}><Plus className="size-4" />Add item</button>
        {written && (written.bn || written.en) ? <button type="button" className={btn.secondary} onClick={take}><ListPlus className="size-4" />Take papers from the written list</button> : null}
      </div>
      {note ? <p role="status" className="text-sm font-semibold text-forest-800">{note}</p> : null}
      {ready.length ? (
        <details className="rounded-xl border border-ink-100 bg-white" open={list} onToggle={(e) => setList(e.currentTarget.open)}>
          <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-forest-950">Ready list: papers you can switch on ({ready.length})</summary>
          <div className="space-y-4 border-t border-ink-100 p-4">
            {DOC_GROUPS.map((g) => {
              const items = ready.filter((d) => groupOf(d.for) === g);
              return items.length ? (
                <div key={g}>
                  <p className="mb-2 text-xs font-semibold text-ink-500">{DOC_GROUP_LABEL[g].en}, {DOC_GROUP_LABEL[g].bn}</p>
                  <ul className="grid gap-1.5 sm:grid-cols-2">{items.map((d) => (
                    <li key={d.label_en}><button type="button" onClick={() => onChange([...rows, { ...d }])} aria-label={`Show ${d.label_en}`} className="flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left hover:bg-sand-100"><span className={eye(false)}><EyeOff className="size-4" /></span><span className="text-sm leading-tight text-ink-900">{d.label_en}<span className="block text-ink-500">{d.label_bn}</span></span></button></li>
                  ))}</ul>
                </div>
              ) : null;
            })}
          </div>
        </details>
      ) : null}
    </div>
  );
}
