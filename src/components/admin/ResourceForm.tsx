'use client';
import { DateInput, DateTimeInput } from '@/components/DateInput';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ExternalLink, Film, GripVertical, ImagePlus, Loader2, Plus, Trash2, X } from 'lucide-react';
import { columnsOf, getResource, type Field } from '@/lib/admin/resources';
import { cn } from '@/lib/cn';
import { ApiError, useAdmin } from './AdminProvider';
import { MediaPicker } from './MediaPicker';
import { parseVideo } from '@/lib/video';
import { DocsInput } from './DocsInput';
import { RichText } from './RichText';
import { btn, inputCls } from './ui';

type Row = Record<string, any>;
type Lang = 'bn' | 'en';

const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120);

function toInput(f: Field, v: any): any {
  if (f.type === 'checkbox') return v === undefined || v === null ? !!f.default : !!Number(v);
  if (f.type === 'gallery' || f.type === 'repeater' || f.type === 'docs') {
    if (Array.isArray(v)) return v;
    try { const p = JSON.parse(v || '[]'); return Array.isArray(p) ? p : []; } catch { return []; }
  }
  if (f.type === 'datetime') return v ? String(v).replace(' ', 'T').slice(0, 16) : '';
  if (v === null || v === undefined) return f.default !== undefined ? String(f.default) : '';
  return String(v);
}

export function ResourceForm({ resourceKey, row, relations }: { resourceKey: string; row: Row | null; relations: Record<string, { value: number; label: string }[]> }) {
  const r = getResource(resourceKey)!;
  const router = useRouter();
  const { api, toast } = useAdmin();
  const isNew = !row;
  const initial = useMemo(() => {
    const o: Row = {};
    for (const f of r.fields) for (const c of columnsOf(f)) o[c] = toInput(f, row?.[c]);
    return o;
  }, [r, row]);
  const [data, setData] = useState<Row>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [lang, setLang] = useState<Lang>('bn');
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const slugTouched = useRef(!isNew);

  const set = useCallback((col: string, v: any) => {
    setData((d) => {
      const next = { ...d, [col]: v };
      if (!slugTouched.current && 'slug' in d && (col === 'title_en' || col === 'name_en')) next.slug = slugify(String(v));
      return next;
    });
    setDirty(true);
    setErrors((e) => (e[col] ? { ...e, [col]: '' } : e));
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  const save = useCallback(async (statusOverride?: string) => {
    setSaving(true);
    const payload = { ...data, ...(statusOverride ? { status: statusOverride } : {}) };
    try {
      if (isNew) {
        const res = await api<{ id: number }>(`/api/erp/r/${r.key}`, { body: payload });
        setDirty(false);
        toast(`${r.singular} created`);
        router.replace(`/erp/r/${r.key}/${res.id}`);
      } else {
        await api(`/api/erp/r/${r.key}/${row!.id}`, { method: 'PUT', body: payload });
        if (statusOverride) setData((d) => ({ ...d, status: statusOverride }));
        setDirty(false);
        toast('Saved');
        router.refresh();
      }
      setErrors({});
    } catch (e) {
      const err = e as ApiError;
      if (err.details) {
        setErrors(err.details);
        const firstEn = Object.keys(err.details).find((k) => err.details![k]);
        if (firstEn?.endsWith('_en')) setLang('en'); else if (firstEn?.endsWith('_bn')) setLang('bn');
      }
      toast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }, [api, data, isNew, r, row, router, toast]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); if (!saving) save(); } };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [save, saving]);

  async function remove() {
    if (!row || !confirm('Delete this item permanently?')) return;
    try {
      await api(`/api/erp/r/${r.key}/${row.id}`, { method: 'DELETE' });
      setDirty(false);
      toast('Deleted');
      router.replace(`/erp/r/${r.key}`);
    } catch (e) { toast((e as Error).message, 'error'); }
  }

  const main = r.fields.filter((f) => !f.group || f.group === 'main');
  const side = r.fields.filter((f) => f.group === 'side');
  const seo = r.fields.filter((f) => f.group === 'seo');
  const hasI18n = r.fields.some((f) => f.i18n);
  const enMissing = r.fields.some((f) => f.i18n && f.required && !String(data[`${f.name}_en`] || '').trim());
  const errCount = Object.values(errors).filter(Boolean).length;
  const pub = row && r.publicPath ? r.publicPath(row) : null;
  const titleCol = ['title_bn', 'name_bn', 'label_bn', 'question_bn', 'heading_bn', 'section_key', 'from_path', 'page_key'].find((c) => row?.[c]);

  const field = (f: Field) => <FieldInput key={f.name} f={f} data={data} set={set} errors={errors} lang={lang} relations={relations} onSlugEdit={() => { slugTouched.current = true; }} />;

  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }} noValidate>
      <div className="sticky top-0 z-20 -mx-4 mb-6 flex flex-wrap items-center gap-3 border-b border-ink-100 bg-sand-100/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
        <Link href={`/erp/r/${r.key}`} className={btn.ghost} aria-label={`Back to ${r.label}`}><ArrowLeft className="size-5" /></Link>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-ink-500">{r.label}</p>
          <h1 className="truncate text-lg font-bold text-forest-950">{isNew ? `New ${r.singular.toLowerCase()}` : String(row?.[titleCol || 'id'] ?? '')}</h1>
        </div>
        {dirty ? <span className="text-xs text-ink-500">Unsaved changes</span> : null}
        {pub && row?.status === 'published' ? <a href={pub} target="_blank" className={btn.secondary}><ExternalLink className="size-4" />View</a> : null}
        {r.hasStatus && data.status !== 'published' ? <button type="button" className={btn.secondary} disabled={saving} onClick={() => save('published')}>Publish</button> : null}
        <button className={btn.primary} disabled={saving}>{saving ? <Loader2 className="size-4 animate-spin" /> : null}{isNew ? 'Create' : 'Save'}</button>
      </div>
      {errCount ? <p role="alert" className="mb-4 rounded-md bg-ember-50 px-4 py-3 text-sm text-ember-700">Please fix {errCount} highlighted field{errCount > 1 ? 's' : ''}.</p> : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          <section className="rounded-xl border border-ink-100 bg-white p-5">
            {hasI18n ? (
              <div role="tablist" aria-label="Content language" className="mb-5 inline-flex rounded-lg bg-sand-100 p-1 text-sm">
                {(['bn', 'en'] as Lang[]).map((l) => (
                  <button key={l} type="button" role="tab" aria-selected={lang === l} onClick={() => setLang(l)} className={cn('relative rounded-md px-4 py-1.5 font-semibold', lang === l ? 'bg-white text-forest-900 shadow-sm' : 'text-ink-500')}>
                    {l === 'bn' ? 'বাংলা' : 'English'}
                    {l === 'en' && enMissing ? <span className="absolute right-1 top-1 size-1.5 rounded-full bg-ember-600" title="English translation incomplete" /> : null}
                  </button>
                ))}
              </div>
            ) : null}
            {hasI18n && lang === 'en' ? <p className="-mt-2 mb-4 text-xs text-ink-500">Empty English fields fall back to Bengali on the English site, with a small &ldquo;translation pending&rdquo; note.</p> : null}
            <div className="space-y-5">{main.map(field)}</div>
          </section>
          {seo.length ? (
            <section className="rounded-xl border border-ink-100 bg-white p-5">
              <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-ink-500">Search & social ({lang === 'bn' ? 'বাংলা' : 'English'})</h2>
              <SerpPreview title={data[`seo_title_${lang}`] || data[`title_${lang}`] || data[`name_${lang}`] || ''} desc={data[`seo_description_${lang}`] || data[`summary_${lang}`] || data[`excerpt_${lang}`] || ''} path={pub || ''} />
              <div className="mt-5 space-y-5">{seo.map(field)}</div>
            </section>
          ) : null}
        </div>
        {side.length || !isNew ? (
          <aside className="space-y-6">
            {side.length ? <section className="space-y-5 rounded-xl border border-ink-100 bg-white p-5">{side.map(field)}</section> : null}
            {!isNew && r.canDelete !== false ? (
              <section className="rounded-xl border border-ink-100 bg-white p-5 text-sm">
                <p className="text-ink-500">Created {row?.created_at?.slice(0, 16) || '–'}<br />Updated {row?.updated_at?.slice(0, 16) || '–'}</p>
                <button type="button" onClick={remove} className={`${btn.danger} mt-4 w-full`}><Trash2 className="size-4" />Delete</button>
              </section>
            ) : null}
          </aside>
        ) : null}
      </div>
    </form>
  );
}

function SerpPreview({ title, desc, path }: { title: string; desc: string; path: string }) {
  const d = desc.replace(/<[^>]+>/g, '');
  return (
    <div className="rounded-lg border border-ink-100 p-4" aria-label="Google preview">
      <p className="text-xs text-ink-500">vromonchokro.com{path}</p>
      <p className="mt-1 truncate text-lg text-[#1a0dab]">{title || 'Page title'}</p>
      <p className="mt-1 line-clamp-2 text-sm text-ink-700">{d || 'Meta description appears here.'}</p>
      <p className={cn('mt-2 text-xs', title.length > 65 ? 'text-ember-700' : 'text-ink-300')}>Title {title.length}/60 · Description {d.length}/155</p>
    </div>
  );
}

function FieldInput({ f, data, set, errors, lang, relations, onSlugEdit }: {
  f: Field; data: Row; set: (c: string, v: any) => void; errors: Record<string, string>; lang: Lang;
  relations: Record<string, { value: number; label: string }[]>; onSlugEdit: () => void;
}) {
  const col = f.i18n ? `${f.name}_${lang}` : f.name;
  const id = `f-${col}`;
  const err = errors[col];
  const v = data[col];
  const required = f.required && (!f.i18n || lang === 'bn');
  const common = { id, 'aria-invalid': err ? true : undefined, 'aria-describedby': err || f.help ? `${id}-h` : undefined } as const;
  let input: React.ReactNode;

  switch (f.type) {
    case 'textarea': case 'lines':
      input = <textarea {...common} rows={f.type === 'lines' ? 5 : 3} value={v} onChange={(e) => set(col, e.target.value)} className={inputCls} lang={f.i18n ? lang : undefined} />; break;
    case 'richtext':
      input = <RichText key={col} id={id} value={v} onChange={(h) => set(col, h)} invalid={!!err} />; break;
    case 'checkbox':
      return (
        <label className="flex items-center gap-2.5 text-sm font-medium text-ink-700">
          <input type="checkbox" id={id} checked={!!v} onChange={(e) => set(col, e.target.checked)} className="size-4 accent-forest-700" />
          {f.label}
        </label>
      );
    case 'select':
      input = <select {...common} value={v} onChange={(e) => set(col, e.target.value)} className={inputCls}>{f.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>; break;
    case 'relation':
      input = (
        <select {...common} value={v} onChange={(e) => set(col, e.target.value)} className={inputCls}>
          <option value="">None</option>
          {(relations[f.name] || []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      ); break;
    case 'number': case 'money':
      input = <input {...common} type="number" inputMode="decimal" step={f.type === 'money' ? '0.01' : '1'} min={0} value={v} onChange={(e) => set(col, e.target.value)} className={inputCls} />; break;
    case 'datetime':
      input = <DateTimeInput {...common} value={String(v ?? '')} onChange={(x) => set(col, x)} className={inputCls} />; break;
    case 'date':
      input = <DateInput {...common} value={String(v ?? '')} onChange={(x) => set(col, x)} className={inputCls} />; break;
    case 'slug':
      input = <input {...common} value={v} onChange={(e) => { onSlugEdit(); set(col, e.target.value.toLowerCase()); }} className={`${inputCls} font-mono text-sm`} spellCheck={false} />; break;
    case 'image':
      input = <ImageInput id={id} value={v} onChange={(p) => set(col, p)} />; break;
    case 'video':
      input = <VideoInput id={id} value={v} onChange={(p) => set(col, p)} />; break;
    case 'gallery':
      input = <GalleryInput value={v} onChange={(arr) => set(col, arr)} />; break;
    case 'docs':
      input = <DocsInput value={v} onChange={(arr) => set(col, arr)} written={'requirements_bn' in data ? { bn: data.requirements_bn || '', en: data.requirements_en || '' } : undefined} />; break;
    case 'repeater':
      input = <RepeaterInput f={f} value={v} onChange={(arr) => set(col, arr)} />; break;
    default:
      input = <input {...common} type={f.type === 'url' ? 'text' : 'text'} value={v} maxLength={f.max} onChange={(e) => set(col, e.target.value)} className={inputCls} lang={f.i18n ? lang : undefined} />;
  }

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink-700">
        {f.label}{f.i18n ? <span className="ml-1 text-xs font-normal text-ink-300">({lang === 'bn' ? 'বাংলা' : 'English'})</span> : null}
        {required ? <span className="text-ember-600"> *</span> : null}
      </label>
      {input}
      {err ? <p id={`${id}-h`} className="mt-1 text-xs font-medium text-ember-700">{err}</p> : f.help ? <p id={`${id}-h`} className="mt-1 text-xs text-ink-500">{f.help}</p> : null}
    </div>
  );
}

function VideoInput({ id, value, onChange }: { id: string; value: string; onChange: (p: string) => void }) {
  const [open, setOpen] = useState(false);
  const info = parseVideo(value);
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <input id={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder="https://youtu.be/…  or  /uploads/…mp4" className={inputCls} />
        <button type="button" className={btn.secondary} onClick={() => setOpen(true)}><Film className="size-4" />Choose / upload</button>
      </div>
      {value ? (
        <p className={`text-xs ${info ? 'text-forest-700' : 'text-ember-700'}`}>{info ? `Recognised: ${info.label}${info.vertical ? ' (vertical)' : ''}${info.platform === 'tiktok' && !info.embed ? ' · use the full tiktok.com/@user/video/… link to play it on the site' : ''}` : 'Not recognised as a playable video link.'}</p>
      ) : null}
      <MediaPicker kind="video" open={open} onClose={() => setOpen(false)} onPick={([p]) => onChange(p)} />
    </div>
  );
}

function ImageInput({ id, value, onChange }: { id: string; value: string; onChange: (p: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="max-w-sm">
      {value ? (
        <div className="group relative overflow-hidden rounded-lg border border-ink-100">
          <img src={value} alt="" className="aspect-[16/10] w-full object-cover" />
          <div className="absolute inset-x-0 bottom-0 flex gap-2 bg-gradient-to-t from-black/70 to-transparent p-2">
            <button type="button" className="rounded bg-white/90 px-2 py-1 text-xs font-semibold" onClick={() => setOpen(true)}>Change</button>
            <button type="button" className="rounded bg-white/90 px-2 py-1 text-xs font-semibold text-ember-700" onClick={() => onChange('')}>Remove</button>
          </div>
        </div>
      ) : (
        <button id={id} type="button" onClick={() => setOpen(true)} className="flex aspect-[16/10] w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-ink-100 text-sm text-ink-500 hover:border-forest-600 hover:text-forest-800">
          <ImagePlus className="size-6" />Choose image
        </button>
      )}
      <MediaPicker open={open} onClose={() => setOpen(false)} onPick={([p]) => onChange(p)} />
    </div>
  );
}

function GalleryInput({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const [drag, setDrag] = useState<number | null>(null);
  const move = (from: number, to: number) => { const n = [...value]; const [x] = n.splice(from, 1); n.splice(to, 0, x); onChange(n); };
  return (
    <div>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {value.map((src, i) => (
          <li key={src + i} draggable onDragStart={() => setDrag(i)} onDragOver={(e) => e.preventDefault()} onDrop={() => { if (drag !== null && drag !== i) move(drag, i); setDrag(null); }}
            className="group relative aspect-square overflow-hidden rounded-md border border-ink-100 bg-sand-100">
            <img src={src} alt="" className="size-full object-cover" loading="lazy" />
            <span className="absolute left-1 top-1 cursor-grab rounded bg-white/90 p-0.5 text-ink-500"><GripVertical className="size-3.5" /></span>
            <div className="absolute inset-x-1 bottom-1 flex justify-between opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
              <button type="button" disabled={i === 0} onClick={() => move(i, i - 1)} className="rounded bg-white/90 px-1.5 text-xs disabled:opacity-40" aria-label="Move left">←</button>
              <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} className="rounded bg-white/90 px-1.5 text-ember-700" aria-label="Remove image"><X className="size-3.5" /></button>
              <button type="button" disabled={i === value.length - 1} onClick={() => move(i, i + 1)} className="rounded bg-white/90 px-1.5 text-xs disabled:opacity-40" aria-label="Move right">→</button>
            </div>
          </li>
        ))}
        <li>
          <button type="button" onClick={() => setOpen(true)} className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed border-ink-100 text-xs text-ink-500 hover:border-forest-600"><Plus className="size-5" />Add</button>
        </li>
      </ul>
      <p className="mt-1 text-xs text-ink-500">{value.length} image{value.length === 1 ? '' : 's'}. Drag to reorder.</p>
      <MediaPicker open={open} multiple onClose={() => setOpen(false)} onPick={(ps) => onChange([...value, ...ps.filter((p) => !value.includes(p))])} />
    </div>
  );
}

function RepeaterInput({ f, value, onChange }: { f: Field; value: Row[]; onChange: (v: Row[]) => void }) {
  const subs = f.subfields || [];
  const update = (i: number, k: string, v: string) => onChange(value.map((row, j) => (j === i ? { ...row, [k]: v } : row)));
  const move = (i: number, d: number) => { const n = [...value]; [n[i], n[i + d]] = [n[i + d], n[i]]; onChange(n); };
  return (
    <div className="space-y-3">
      {value.map((row, i) => (
        <fieldset key={i} className="rounded-lg border border-ink-100 p-3">
          <legend className="px-1 text-xs font-semibold text-ink-500">#{i + 1}</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {subs.map((s) => s.images ? (
              <div key={s.name} className="text-xs font-medium text-ink-700 sm:col-span-2"><p className="mb-1">{s.label}</p>
                <GalleryInput value={String(row[s.name] || '').split('\n').filter(Boolean)} onChange={(v) => update(i, s.name, v.join('\n'))} /></div>
            ) : (
              <label key={s.name} className={cn('block text-xs font-medium text-ink-700', s.textarea && 'sm:col-span-1')}>
                {s.label}
                {s.textarea
                  ? <textarea rows={3} value={row[s.name] || ''} onChange={(e) => update(i, s.name, e.target.value)} className={`${inputCls} mt-1`} />
                  : <input value={row[s.name] || ''} onChange={(e) => update(i, s.name, e.target.value)} className={`${inputCls} mt-1`} />}
              </label>
            ))}
          </div>
          <div className="mt-2 flex justify-end gap-1">
            <button type="button" className={btn.ghost} disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up">↑</button>
            <button type="button" className={btn.ghost} disabled={i === value.length - 1} onClick={() => move(i, 1)} aria-label="Move down">↓</button>
            <button type="button" className={`${btn.ghost} text-ember-700`} onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label="Remove row"><Trash2 className="size-4" /></button>
          </div>
        </fieldset>
      ))}
      <button type="button" className={btn.secondary} onClick={() => onChange([...value, Object.fromEntries(subs.map((s) => [s.name, '']))])}><Plus className="size-4" />Add row</button>
    </div>
  );
}
