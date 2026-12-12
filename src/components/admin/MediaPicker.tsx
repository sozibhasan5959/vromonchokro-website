'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Loader2, Search, Upload, X } from 'lucide-react';
import { useAdmin } from './AdminProvider';
import { btn, inputCls } from './ui';

type Media = { id: number; path: string; original_name: string; mime: string; width: number | null; height: number | null; alt_en: string | null };

export function useUpload() {
  const { api, toast } = useAdmin();
  const [uploading, setUploading] = useState(false);
  const upload = useCallback(async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (!list.length) return [];
    setUploading(true);
    try {
      const form = new FormData();
      list.forEach((f) => form.append('file', f));
      const res = await api<{ items: { id: number; path: string }[] }>('/api/admin/media', { form });
      toast(`${res.items.length} file${res.items.length > 1 ? 's' : ''} uploaded`);
      return res.items;
    } catch (e) {
      toast((e as Error).message, 'error');
      return [];
    } finally {
      setUploading(false);
    }
  }, [api, toast]);
  return { upload, uploading };
}

/** Modal library browser. multiple=true returns several paths at once (galleries). */
export function MediaPicker({ open, multiple, onClose, onPick }: { open: boolean; multiple?: boolean; onClose: () => void; onPick: (paths: string[]) => void }) {
  const { api } = useAdmin();
  const [items, setItems] = useState<Media[]>([]);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [sel, setSel] = useState<string[]>([]);
  const [url, setUrl] = useState('');
  const { upload, uploading } = useUpload();
  const fileRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const load = useCallback(async (p = 1, query = q) => {
    setLoading(true);
    try {
      const res = await api<{ rows: Media[]; pages: number }>(`/api/admin/media?page=${p}&q=${encodeURIComponent(query)}`);
      setItems(p === 1 ? res.rows : (prev) => [...prev, ...res.rows]);
      setPages(res.pages); setPage(p);
    } finally {
      setLoading(false);
    }
  }, [api, q]);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) { d.showModal(); setSel([]); load(1); }
    if (!open && d.open) d.close();
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  function applyUrl() {
    if (/^(https:\/\/|\/(seed|uploads|brand)\/)/.test(url.trim())) { onPick([url.trim()]); onClose(); setUrl(''); }
  }

  function toggle(p: string) {
    if (!multiple) { onPick([p]); onClose(); return; }
    setSel((s) => (s.includes(p) ? s.filter((x) => x !== p) : [...s, p]));
  }

  async function onFiles(files: FileList | null) {
    if (!files) return;
    const added = await upload(files);
    if (!added.length) return;
    if (!multiple) { onPick([added[0].path]); onClose(); return; }
    setSel((s) => [...s, ...added.map((a) => a.path)]);
    load(1);
  }

  return (
    <dialog ref={dialogRef} onClose={onClose} className="m-auto w-[min(96vw,1000px)] rounded-xl p-0 backdrop:bg-black/60">
      <div className="flex max-h-[88vh] flex-col">
        <div className="flex items-center justify-between border-b border-ink-100 px-5 py-3">
          <h2 className="font-semibold">Media library</h2>
          <button type="button" onClick={onClose} className={btn.ghost} aria-label="Close"><X className="size-5" /></button>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 px-5 py-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-300" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); load(1, q); } }} placeholder="Search files (Enter)" aria-label="Search files" className={`${inputCls} pl-9`} />
          </div>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif" multiple={multiple} hidden onChange={(e) => { onFiles(e.target.files); e.target.value = ''; }} />
          <button type="button" className={btn.primary} onClick={() => fileRef.current?.click()} disabled={uploading}>{uploading ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}Upload</button>
        </div>
        <div className="flex-1 overflow-y-auto p-5"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); onFiles(e.dataTransfer.files); }}>
          {items.length ? (
            <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
              {items.filter((m) => m.mime.startsWith('image/')).map((m) => {
                const on = sel.includes(m.path);
                return (
                  <li key={m.id}>
                    <button type="button" onClick={() => toggle(m.path)} className={`group relative block aspect-square w-full overflow-hidden rounded-lg border-2 ${on ? 'border-forest-600' : 'border-transparent'}`} title={m.original_name}>
                      <img src={m.path} alt={m.alt_en || ''} className="size-full object-cover" loading="lazy" />
                      {on ? <span className="absolute right-1.5 top-1.5 rounded-full bg-forest-600 p-0.5 text-white"><Check className="size-3.5" /></span> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : loading ? <p className="text-center text-sm text-ink-500">Loading…</p> : <p className="py-10 text-center text-sm text-ink-500">No files yet. Upload or drop images here.</p>}
          {page < pages ? <div className="mt-4 text-center"><button type="button" className={btn.secondary} onClick={() => load(page + 1)} disabled={loading}>Load more</button></div> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-ink-100 px-5 py-3">
          <div className="flex flex-1 gap-2">
            <input value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); applyUrl(); } }} placeholder="…or paste an https:// image URL" aria-label="Image URL" className={inputCls} />
            <button type="button" className={btn.secondary} onClick={applyUrl}>Use URL</button>
          </div>
          {multiple ? <button type="button" className={btn.primary} disabled={!sel.length} onClick={() => { onPick(sel); onClose(); }}>Add {sel.length || ''} selected</button> : null}
        </div>
      </div>
    </dialog>
  );
}
