'use client';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { Cloud, Copy, Link2, Loader2, Trash2, Upload, X } from 'lucide-react';
import { ApiError, useAdmin } from './AdminProvider';
import { isVideoMedia, MediaThumb, ProgressBar } from './MediaPicker';
import { useSmartUpload } from './smart-upload';
import { btn, inputCls } from './ui';

type Media = { id: number; path: string; original_name: string; mime: string; storage?: string; size_bytes: number; width: number | null; height: number | null; alt_bn: string | null; alt_en: string | null; folder: string | null; created_at: string };

export function MediaLibrary({ items }: { items: Media[] }) {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const { upload, addLink, busy: uploading, progress, cloud } = useSmartUpload();
  const [link, setLink] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const [sel, setSel] = useState<Media | null>(null);
  const [drag, setDrag] = useState(false);

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    const res = await upload(files);
    if (res.length) router.refresh();
  }

  async function saveMeta(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!sel) return;
    const f = new FormData(e.currentTarget);
    try {
      await api(`/api/erp/media/${sel.id}`, { method: 'PUT', body: { alt_bn: f.get('alt_bn'), alt_en: f.get('alt_en'), folder: f.get('folder') } });
      toast('Saved'); router.refresh();
    } catch (err) { toast((err as Error).message, 'error'); }
  }

  async function remove(force = false) {
    if (!sel) return;
    if (!force && !confirm('Delete this file?')) return;
    try {
      await api(`/api/erp/media/${sel.id}${force ? '?force=1' : ''}`, { method: 'DELETE' });
      toast('Deleted'); setSel(null); router.refresh();
    } catch (err) {
      const x = err as ApiError;
      if (x.status === 409 && confirm(x.message)) return remove(true);
      if (x.status !== 409) toast(x.message, 'error');
    }
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div>
        <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); onFiles(e.dataTransfer.files); }}
          className={`mb-4 flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-6 text-sm ${drag ? 'border-forest-600 bg-forest-50' : 'border-ink-100 bg-white'}`}>
          <input ref={fileRef} type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif,image/gif,video/mp4,video/quicktime,video/webm" hidden onChange={(e) => { onFiles(e.target.files); e.target.value = ''; }} />
          <button type="button" className={btn.primary} onClick={() => fileRef.current?.click()} disabled={uploading}>{uploading ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}Upload images or videos</button>
          <ProgressBar value={progress} />
          <p className="text-center text-ink-500">{cloud
            ? <><Cloud className="mr-1 inline size-4 text-sky-700" />Files go straight to your Cloudinary account, so they use no space or bandwidth on this server.</>
            : 'or drop files here. Images are converted to optimised WebP (max 2000px) and stripped of location data. Videos (MP4, MOV, WebM) are kept as uploaded; for big videos use YouTube or turn on Cloudinary in Settings > Media.'}</p>
          <form className="mt-2 flex w-full max-w-xl gap-2" onSubmit={async (e) => { e.preventDefault(); if (await addLink(link.trim())) { setLink(''); router.refresh(); } }}>
            <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="Add by link: Cloudinary, image URL, YouTube, Facebook, Instagram, TikTok, .mp4" aria-label="Add by link" className={inputCls} />
            <button className={btn.secondary} disabled={!link.trim()}><Link2 className="size-4" />Add link</button>
          </form>
        </div>
        {items.length ? (
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {items.map((m) => (
              <li key={m.id}>
                <button type="button" onClick={() => setSel(m)} className={`block aspect-square w-full overflow-hidden rounded-lg border-2 bg-white ${sel?.id === m.id ? 'border-forest-600' : 'border-transparent'}`} title={m.original_name}>
                  <span className="relative block size-full"><MediaThumb m={m} />{m.storage && m.storage !== 'local' ? <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1 text-[10px] font-semibold text-white">{m.storage === 'cloudinary' ? 'Cloudinary' : 'Link'}</span> : null}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="rounded-xl bg-white p-10 text-center text-sm text-ink-500">No uploads yet. Images imported from the old site live in /seed and can still be chosen by URL.</p>}
      </div>
      {sel ? (
        <aside className="h-fit rounded-xl border border-ink-100 bg-white p-5 xl:sticky xl:top-6">
          <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">File details</h2><button type="button" className={btn.ghost} onClick={() => setSel(null)} aria-label="Close"><X className="size-4" /></button></div>
          {isVideoMedia(sel) ? (sel.mime === 'video/link' ? <a href={sel.path} target="_blank" rel="noreferrer" className="block break-all rounded-lg bg-forest-50 p-3 text-sm font-semibold text-forest-800">{sel.path}</a> : <video src={sel.path} controls preload="metadata" className="w-full rounded-lg bg-black" />) : <img src={sel.path} alt="" className="w-full rounded-lg" />}
          <p className="mt-3 break-all text-xs text-ink-500">{sel.original_name}<br />{sel.width && sel.height ? `${sel.width}×${sel.height} · ` : ''}{sel.size_bytes ? (sel.size_bytes > 1048576 ? `${(sel.size_bytes / 1048576).toFixed(1)} MB` : `${Math.round(sel.size_bytes / 1024)} KB`) : ''}{sel.storage === 'cloudinary' ? ' · on Cloudinary' : sel.storage === 'link' ? ' · external link' : ''} · {String(sel.created_at).slice(0, 10)}</p>
          {sel.storage === 'cloudinary' ? <p className="mt-1 text-xs text-ink-500">Deleting here removes it from this library only. Delete it in Cloudinary too if you no longer need it.</p> : null}
          <button type="button" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-forest-800" onClick={() => { navigator.clipboard.writeText(sel.path); toast('Path copied'); }}><Copy className="size-3.5" />Copy path</button>
          <form key={sel.id} onSubmit={saveMeta} className="mt-4 space-y-3">
            <label className="block text-sm">Alt text (বাংলা)<input name="alt_bn" defaultValue={sel.alt_bn || ''} className={`${inputCls} mt-1`} /></label>
            <label className="block text-sm">Alt text (English)<input name="alt_en" defaultValue={sel.alt_en || ''} className={`${inputCls} mt-1`} /></label>
            <label className="block text-sm">Folder<input name="folder" defaultValue={sel.folder || ''} className={`${inputCls} mt-1`} /></label>
            <div className="flex gap-2"><button className={btn.primary}>Save</button><button type="button" onClick={() => remove()} className={btn.danger}><Trash2 className="size-4" />Delete</button></div>
          </form>
        </aside>
      ) : null}
    </div>
  );
}
