'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, ExternalLink, Film, ImagePlus, Loader2, Plus, Star, Trash2, X } from 'lucide-react';
import { useAdmin } from './AdminProvider';
import { MediaPicker } from './MediaPicker';
import { btn, inputCls } from './ui';

type Media = { type: 'image' | 'video'; url: string };

export function MemoryActions({ id, status, featured }: { id: number; status: string; featured: boolean }) {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [busy, setBusy] = useState('');
  async function act(key: string, body: Record<string, unknown> | null, msg: string) {
    setBusy(key);
    try {
      if (body) await api(`/api/erp/memories/${id}`, { method: 'PATCH', body });
      else await api(`/api/erp/memories/${id}`, { method: 'DELETE' });
      toast(msg); router.refresh();
    } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(''); }
  }
  const spin = (k: string) => (busy === k ? <Loader2 className="size-4 animate-spin" /> : null);
  return (
    <div className="flex flex-wrap gap-2">
      {status !== 'approved' ? <button type="button" className={btn.primary} disabled={!!busy} onClick={() => act('a', { status: 'approved' }, 'Approved. It now shows on the website.')}>{spin('a') || <Check className="size-4" />}Approve</button> : null}
      {status !== 'rejected' ? <button type="button" className={btn.secondary} disabled={!!busy} onClick={() => act('r', { status: 'rejected' }, 'Rejected. Hidden from the website.')}>{spin('r') || <X className="size-4" />}{status === 'approved' ? 'Hide' : 'Reject'}</button> : null}
      {status === 'approved' ? <button type="button" className={btn.secondary} disabled={!!busy} onClick={() => act('f', { is_featured: !featured }, featured ? 'Removed from featured' : 'Featured: shown first')}>{spin('f') || <Star className={`size-4 ${featured ? 'fill-amber-400 text-amber-500' : ''}`} />}{featured ? 'Unfeature' : 'Feature'}</button> : null}
      <button type="button" className={btn.danger} disabled={!!busy} onClick={() => { if (confirm('Delete this memory and its uploaded files?')) act('d', null, 'Deleted'); }}>{spin('d') || <Trash2 className="size-4" />}Delete</button>
    </div>
  );
}

/** Staff add a memory directly: photos/videos from the library, or a social post link. */
export function AddMemory() {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [media, setMedia] = useState<Media[]>([]);
  const [pick, setPick] = useState<'image' | 'video' | null>(null);
  const [busy, setBusy] = useState(false);
  if (!open) return <button type="button" className={btn.primary} onClick={() => setOpen(true)}><Plus className="size-4" />Add a memory or review</button>;
  return (
    <form className="mb-6 grid gap-3 rounded-xl border border-ink-100 bg-white p-5 md:grid-cols-2" onSubmit={async (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      setBusy(true);
      try {
        await api('/api/erp/memories', { body: { name: f.get('name'), location: f.get('location'), trip: f.get('trip'), story: f.get('story'), rating: f.get('rating'), social_url: f.get('social_url'), is_featured: f.get('is_featured') === 'on', media } });
        toast('Memory added and published'); setOpen(false); setMedia([]); router.refresh();
      } catch (err) { toast((err as Error).message, 'error'); } finally { setBusy(false); }
    }}>
      <label className="text-sm font-medium">Guest name *<input name="name" required className={`${inputCls} mt-1`} /></label>
      <label className="text-sm font-medium">Trip or place<input name="trip" className={`${inputCls} mt-1`} /></label>
      <label className="text-sm font-medium">Guest location<input name="location" className={`${inputCls} mt-1`} /></label>
      <label className="text-sm font-medium">Facebook / Instagram / TikTok / YouTube link<input name="social_url" placeholder="https://www.instagram.com/reel/…" className={`${inputCls} mt-1`} /></label>
      <label className="text-sm font-medium">Star rating<select name="rating" defaultValue="" className={`${inputCls} mt-1`}><option value="">No rating</option>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} stars</option>)}</select></label>
      <label className="text-sm font-medium md:col-span-2">Review, story or caption<textarea name="story" rows={3} className={`${inputCls} mt-1`} /></label>
      <div className="md:col-span-2">
        <div className="flex flex-wrap gap-2">
          {media.map((m, i) => (
            <span key={m.url} className="relative size-20 overflow-hidden rounded-lg bg-ink-100">
              {m.type === 'image' ? <img src={m.url} alt="" className="size-full object-cover" /> : <span className="grid size-full place-items-center text-xs"><Film className="size-5" /></span>}
              <button type="button" onClick={() => setMedia(media.filter((_, n) => n !== i))} className="absolute right-0.5 top-0.5 rounded-full bg-black/60 p-0.5 text-white" aria-label="Remove"><X className="size-3" /></button>
            </span>
          ))}
          <button type="button" className={btn.secondary} onClick={() => setPick('image')}><ImagePlus className="size-4" />Photos</button>
          <button type="button" className={btn.secondary} onClick={() => setPick('video')}><Film className="size-4" />Video</button>
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_featured" className="size-4 accent-forest-700" />Feature (show first)</label>
      <div className="flex justify-end gap-2"><button type="button" className={btn.secondary} onClick={() => setOpen(false)}>Cancel</button><button className={btn.primary} disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : null}Publish</button></div>
      <MediaPicker kind={pick || 'image'} multiple={pick === 'image'} open={!!pick} onClose={() => setPick(null)} onPick={(ps) => setMedia([...media, ...ps.filter((p) => !media.some((m) => m.url === p)).map((url) => ({ type: pick || 'image', url }))])} />
    </form>
  );
}

export function ExternalPost({ url }: { url: string }) {
  return <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 break-all text-sm font-semibold text-forest-700 hover:underline">{url}<ExternalLink className="size-3.5 shrink-0" /></a>;
}
