'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ExternalLink, Loader2, Pencil, RotateCcw, Search } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useAdmin } from './AdminProvider';
import { SettingsForm } from './SettingsForm';
import { btn, inputCls } from './ui';

export type CmsPart = { key: string; title: string; bn: string; view?: string; links: { href: string; label: string; hint?: string }[]; settings: { key: string; value: Record<string, unknown> }[] };
type Text = { key: string; area: string; bn: string; en: string };
type Over = { bn: Record<string, string>; en: Record<string, string> };
const marks = (s: string): string[] => s.match(/\{\w+\}/g) || [];

/** The exact text first, then texts that start with the words, then words inside. */
const rank = (v: string[], s: string) => Math.min(...v.map((x) => { const t = x.toLowerCase(); return t === s ? 0 : t.startsWith(s) ? 1 : ` ${t}`.includes(` ${s}`) ? 2 : 3; }));

function TextRow({ r, o, set }: { r: Text; o: Over; set: (lang: 'bn' | 'en', key: string, v: string) => void }) {
  const need = [...new Set(marks(r.en).concat(marks(r.bn)))];
  const changed = !!(o.bn[r.key] || o.en[r.key]);
  return (
    <li className="grid gap-x-3 gap-y-1.5 border-t border-ink-100 py-3 first:border-0 md:grid-cols-[1fr_1fr_36px]" data-text={r.key}>
      {(['bn', 'en'] as const).map((lang) => {
        const v = o[lang][r.key] ?? ''; const long = Math.max(r[lang].length, v.length) > 62;
        const lost = v ? need.filter((m) => !v.includes(m)) : [];
        const p = { value: v, placeholder: r[lang], maxLength: 600, lang, 'aria-label': `${r[lang]} (${lang === 'bn' ? 'বাংলা' : 'English'})`, className: cn(inputCls, 'py-2 text-sm placeholder:text-ink-700', v && 'border-forest-600 bg-forest-50/50'), onFocus: () => { if (!v) set(lang, r.key, r[lang]); }, onBlur: () => { if (o[lang][r.key] === r[lang]) set(lang, r.key, ''); } };
        return (
          <div key={lang}>
            {long ? <textarea rows={2} {...p} onChange={(e) => set(lang, r.key, e.target.value)} /> : <input {...p} onChange={(e) => set(lang, r.key, e.target.value)} />}
            {lost.length ? <p className="mt-1 text-xs font-semibold text-ember-700">Keep {lost.join(' ')} in the text: the website puts a number or name there.</p> : null}
          </div>
        );
      })}
      <span>{changed ? <button type="button" className={btn.ghost} aria-label="Back to the original text" title="Back to the original text" onClick={() => { set('bn', r.key, ''); set('en', r.key, ''); }}><RotateCcw className="size-4" /></button> : null}</span>
    </li>
  );
}

/** One dropdown per part of the website. All texts share one Save button; settings blocks save themselves. */
export function CmsBoard({ parts, texts, overrides }: { parts: CmsPart[]; texts: Text[]; overrides: Over }) {
  const { api, toast } = useAdmin();
  const [o, setO] = useState<Over>(overrides);
  const [saved, setSaved] = useState<Over>(overrides);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { const h = location.hash.slice(1); if (parts.some((p) => p.key === h)) setOpen(h); }, [parts]);
  const set = (lang: 'bn' | 'en', key: string, v: string) => setO((x) => ({ ...x, [lang]: { ...x[lang], [key]: v } }));
  const base = useMemo(() => Object.fromEntries(texts.map((t) => [t.key, t])), [texts]);
  const clean = (x: Over) => JSON.stringify((['bn', 'en'] as const).map((l) => Object.entries(x[l]).filter(([k, v]) => v?.trim() && v !== base[k]?.[l]).sort(([a], [b]) => (a < b ? -1 : 1))));
  const dirty = clean(o) !== clean(saved);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const s = q.trim().toLowerCase();
  const hits = useMemo(() => (s ? texts.filter((r) => [r.bn, r.en, o.bn[r.key], o.en[r.key]].some((v) => v?.toLowerCase().includes(s))).map((r) => ({ r, n: rank([o.bn[r.key] || r.bn, o.en[r.key] || r.en], s) })).sort((a, b) => a.n - b.n).slice(0, 60).map((x) => x.r) : []), [s, texts, o]);
  const found = s ? parts.filter((p) => `${p.title} ${p.bn} ${p.links.map((l) => l.label).join(' ')}`.toLowerCase().includes(s)) : [];
  async function save() {
    setBusy(true);
    try { await api('/api/erp/site-text', { method: 'PUT', body: o }); setSaved(o); toast('Saved. The website shows it within a few seconds.'); }
    catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  }
  const links = (p: CmsPart) => (
    <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
      {p.links.map((l) => <li key={l.href + l.label}><Link href={l.href} className="flex h-full items-center gap-3 rounded-lg border border-ink-100 bg-white px-3.5 py-3 hover:border-forest-700"><Pencil className="size-4 shrink-0 text-forest-700" /><span className="text-sm font-semibold leading-tight text-forest-950">{l.label}{l.hint ? <span className="block font-normal text-ink-500">{l.hint}</span> : null}</span></Link></li>)}
    </ul>
  );

  return (
    <div className="pb-24">
      <label className="mb-5 flex items-center gap-3 rounded-xl border border-ink-100 bg-white px-4 focus-within:border-forest-700">
        <Search className="size-5 text-ink-500" /><span className="sr-only">Search</span>
        <input value={q} onChange={(e) => setQ(e.target.value)} data-testid="cms-search" placeholder="Type any words you see on the website, in Bangla or English" className="h-13 w-full bg-transparent outline-none" />
      </label>
      {s ? (
        <div className="space-y-5" data-testid="cms-results">
          {found.map((p) => p.links.length ? <section key={p.key}><h2 className="mb-2 font-bold text-forest-950">{p.title}</h2>{links(p)}</section> : null)}
          <section className="rounded-xl border border-ink-100 bg-white px-4">
            {hits.length ? <ul>{hits.map((r) => <TextRow key={r.key} r={r} o={o} set={set} />)}</ul> : <p className="py-6 text-ink-500">No website text has these words. A tour, event, visa or page is edited in its own list: open that part below.</p>}
          </section>
        </div>
      ) : null}
      <div className={cn('space-y-2.5', s && 'mt-8')}>
        {parts.map((p) => {
          const mine = texts.filter((t) => t.area === p.key);
          if (!p.links.length && !p.settings.length && !mine.length) return null;
          const on = open === p.key;
          const edits = mine.filter((t) => o.bn[t.key] || o.en[t.key]).length;
          return (
            <section key={p.key} id={p.key} className="scroll-mt-4 overflow-hidden rounded-xl border border-ink-100 bg-white" data-area={p.key}>
              <h2><button type="button" aria-expanded={on} onClick={() => setOpen(on ? '' : p.key)} className="flex w-full items-center gap-4 px-5 py-4 text-left hover:bg-sand-100/60">
                <span className="flex-1"><span className="block text-lg font-bold leading-tight text-forest-950">{p.title}</span><span className="text-sm text-ink-500" lang="bn">{p.bn}</span></span>
                {edits ? <span className="rounded-full bg-forest-50 px-2.5 py-1 text-xs font-semibold text-forest-800">{edits} changed</span> : null}
                <ChevronDown className={cn('size-5 shrink-0 text-ink-500 transition', on && 'rotate-180')} />
              </button></h2>
              {on ? (
                <div className="space-y-6 border-t border-ink-100 bg-sand-100/40 p-5">
                  {p.view ? <a href={p.view} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm font-semibold text-forest-700 hover:underline">See it on the website<ExternalLink className="size-4" /></a> : null}
                  {p.links.length ? links(p) : null}
                  {p.settings.map((g) => <SettingsForm key={g.key} group={g.key} value={g.value} />)}
                  {mine.length ? (
                    <details open={!p.links.length && !p.settings.length} className="rounded-xl border border-ink-100 bg-white">
                      <summary className="cursor-pointer px-4 py-3.5 font-semibold text-forest-950">Texts, buttons and messages ({mine.length})</summary>
                      <div className="border-t border-ink-100 px-4"><p className="hidden grid-cols-[1fr_1fr_36px] gap-3 pt-3 text-xs font-semibold text-ink-500 md:grid"><span>বাংলা</span><span>English</span></p><ul>{mine.map((r) => <TextRow key={r.key} r={r} o={o} set={set} />)}</ul></div>
                    </details>
                  ) : null}
                </div>
              ) : null}
            </section>
          );
        })}
      </div>
      {dirty ? (
        <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-4 border-t border-ink-100 bg-white/95 px-5 py-3 backdrop-blur lg:left-64" data-testid="cms-save">
          <p className="text-sm font-semibold text-ink-900">Texts changed, not saved yet</p>
          <span className="flex gap-2"><button type="button" className={btn.secondary} disabled={busy} onClick={() => setO(saved)}>Undo</button><button type="button" className={btn.primary} disabled={busy} onClick={save}>{busy ? <Loader2 className="size-4 animate-spin" /> : null}Save texts</button></span>
        </div>
      ) : null}
    </div>
  );
}
