'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Cloud, Film, Link2, Loader2, Search, Upload, X } from 'lucide-react';
import { useAdmin } from './AdminProvider';
import { useSmartUpload } from './smart-upload';
import { btn, inputCls } from './ui';

type Media = { id: number; path: string; original_name: string; mime: string; storage?: string; width: number | null; height: number | null; alt_en: string | null };

export const isVideoMedia = (m: { mime: string }) => m.mime.startsWith('video/');

/** Small thumbnail for any media row: image, uploaded/Cloudinary video, or a video link. */
export function MediaThumb({ m }: { m: Media }) {
  if (!isVideoMedia(m)) return <img src={m.path} alt={m.alt_en || ''} className="size-full object-cover" loading="lazy" />;
  if (m.mime === 'video/link') return <span className="grid size-full place-items-center bg-forest-900 p-2 text-center text-[11px] font-semibold text-white"><Film className="mb-1 size-5" />{m.original_name}</span>;
  return <video src={`${m.path}#t=0.5`} preload="metadata" muted playsInline className="size-full bg-black object-cover" />;
}

export function ProgressBar({ value }: { value: number | null }) {
  if (value === null) return null;
  return (
    <div className="flex items-center gap-2 text-xs text-ink-500" role="progressbar" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-2 w-40 overflow-hidden rounded-full bg-ink-100"><div className="h-full bg-forest-600 transition-[width]" style={{ width: `${Math.round(value * 100)}%` }} /></div>
      {Math.round(value * 100)}%
    </div>
  );
}

/** Kept for older callers: plain upload with a toast. */
export function useUpload() {
  const { upload, busy } = useSmartUpload();
  return { upload, uploading: busy };
}

/** Modal library browser. kind="video" lists and uploads videos. multiple=true returns several paths at once (galleries). */
export function MediaPicker({ open, multiple, kind = 'image', onClose, onPick }: { open: boolean; multiple?: boolean; kind?: 'image' | 'video'; onClose: () => void; onPick: (paths: string[]) => void }) {
  const { api } = useAdmin();
  const [items, setItems] = useState<Media[]>([]);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [sel, setSel] = useState<string[]>([]);
  const [url, setUrl] = useState('');
  const { upload, addLink, busy, progress, cloud } = useSmartUpload();
  const fileRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const load = useCallback(async (p = 1, query = q) => {
    setLoading(true);
    try {
      const res = await api<{ rows: Media[]; pages: number }>(`/api/erp/media?page=${p}&kind=${kind}&q=${encodeURIComponent(query)}`);
      setItems(p === 1 ? res.rows : (prev) => [...prev, ...res.rows]);
      setPages(res.pages); setPage(p);
    } finally {
      setLoading(false);
    }
  }, [api, q, kind]);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) { d.showModal(); setSel([]); load(1); }
    if (!open && d.open) d.close();
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  async function applyUrl() {
    const v = url.trim();
    if (/^\/(seed|uploads|brand)\//.test(v)) { onPick([v]); onClose(); setUrl(''); return; }
    if (!/^https:\/\//.test(v)) return;
    const added = await addLink(v, kind);
    if (added) { onPick([added.path]); onClose(); setUrl(''); }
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

  const accept = kind === 'video' ? 'video/mp4,video/quicktime,video/webm' : 'image/jpeg,image/png,image/webp,image/avif,image/gif';
  return (
    <dialog ref={dialogRef} onClose={onClose} className="m-auto w-[min(96vw,1000px)] rounded-xl p-0 backdrop:bg-black/60">
      <div className="flex max-h-[88vh] flex-col">
        <div className="flex items-center justify-between border-b border-ink-100 px-5 py-3">
          <h2 className="flex items-center gap-2 font-semibold">{kind === 'video' ? 'Video library' : 'Media library'}{cloud ? <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-xs font-semibold text-sky-800"><Cloud className="size-3.5" />Uploads go to Cloudinary</span> : null}</h2>
          <button type="button" onClick={onClose} className={btn.ghost} aria-label="Close"><X className="size-5" /></button>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 px-5 py-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-300" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); load(1, q); } }} placeholder="Search files (Enter)" aria-label="Search files" className={`${inputCls} pl-9`} />
          </div>
          <input ref={fileRef} type="file" accept={accept} multiple={multiple} hidden onChange={(e) => { onFiles(e.target.files); e.target.value = ''; }} />
          <button type="button" className={btn.primary} onClick={() => fileRef.current?.click()} disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}Upload {kind === 'video' ? 'video' : ''}</button>
          <ProgressBar value={progress} />
        </div>
        <div className="flex-1 overflow-y-auto p-5"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); onFiles(e.dataTransfer.files); }}>
          {items.length ? (
            <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
              {items.map((m) => {
                const on = sel.includes(m.path);
                return (
                  <li key={m.id}>
                    <button type="button" onClick={() => toggle(m.path)} className={`group relative block aspect-square w-full overflow-hidden rounded-lg border-2 ${on ? 'border-forest-600' : 'border-transparent'}`} title={m.original_name}>
                      <MediaThumb m={m} />
                      {m.storage && m.storage !== 'local' ? <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1 text-[10px] font-semibold text-white">{m.storage === 'cloudinary' ? 'Cloudinary' : 'Link'}</span> : null}
                      {on ? <span className="absolute right-1.5 top-1.5 rounded-full bg-forest-600 p-0.5 text-white"><Check className="size-3.5" /></span> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : loading ? <p className="text-center text-sm text-ink-500">Loading…</p> : <p className="py-10 text-center text-sm text-ink-500">{kind === 'video' ? 'No videos yet. Upload an MP4 or paste a YouTube, Facebook, Instagram, TikTok or Cloudinary link below.' : 'No files yet. Upload or drop images here.'}</p>}
          {page < pages ? <div className="mt-4 text-center"><button type="button" className={btn.secondary} onClick={() => load(page + 1)} disabled={loading}>Load more</button></div> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-ink-100 px-5 py-3">
          <div className="flex flex-1 gap-2">
            <input value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); applyUrl(); } }} placeholder={kind === 'video' ? '…or paste a YouTube / Facebook / Instagram / TikTok / Cloudinary / .mp4 link' : '…or paste an https:// image link (Cloudinary, Google Drive direct link, etc.)'} aria-label={kind === 'video' ? 'Video link' : 'Image URL'} className={inputCls} />
            <button type="button" className={btn.secondary} onClick={applyUrl}><Link2 className="size-4" />Use link</button>
          </div>
          {multiple ? <button type="button" className={btn.primary} disabled={!sel.length} onClick={() => { onPick(sel); onClose(); }}>Add {sel.length || ''} selected</button> : null}
        </div>
      </div>
    </dialog>
  );
}
