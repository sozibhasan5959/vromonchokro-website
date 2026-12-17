'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp, Clapperboard, Eye, EyeOff, Film, ImagePlus, Images, Link2, Loader2, Trash2, Upload, X } from 'lucide-react';
import { CImage } from '@/components/site/CImage';
import { HeroVideoBg } from '@/components/site/HeroVideoBg';
import { heroVideo, heroPoster, type HeroConfig } from '@/lib/hero';
import { parseVideo } from '@/lib/video';
import { cn } from '@/lib/cn';
import { useAdmin } from './AdminProvider';
import { MediaPicker } from './MediaPicker';
import { btn, Card, inputCls } from './ui';

export type HeroSlideRow = { id: number; title_bn: string; title_en: string | null; image: string; status: string; sort_order: number };
type Texts = { heading_bn: string; heading_en: string; sub_bn: string; sub_en: string };

function EyeToggle({ on, label, onChange }: { on: boolean; label: string; onChange: (v: boolean) => void }) {
  return (
    <button type="button" onClick={() => onChange(!on)} aria-pressed={on} aria-label={`${on ? 'Hide' : 'Show'} ${label}`} title={on ? 'Shown on the website. Click to hide.' : 'Hidden. Click to show.'}
      className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition',
        on ? 'bg-forest-50 text-forest-800 ring-forest-200 hover:bg-forest-100' : 'bg-sand-100 text-ink-500 ring-ink-100 hover:text-ink-900')}>
      {on ? <Eye className="size-4" /> : <EyeOff className="size-4" />}{on ? 'Shown' : 'Hidden'}
    </button>
  );
}

export function HeroEditor({ initial, texts: t0, slides: s0 }: { initial: HeroConfig; texts: Texts; slides: HeroSlideRow[] }) {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [cfg, setCfg] = useState<HeroConfig>(initial);
  const [texts, setTexts] = useState<Texts>(t0);
  const [slides, setSlides] = useState<HeroSlideRow[]>(s0);
  const [pick, setPick] = useState<null | 'slides' | 'video' | 'poster'>(null);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<number | 'add' | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [lang, setLang] = useState<'bn' | 'en'>('bn');
  const set = <K extends keyof HeroConfig>(k: K, v: HeroConfig[K]) => setCfg((c) => ({ ...c, [k]: v }));

  const vid = useMemo(() => heroVideo(cfg.video), [cfg.video]);
  const vidInfo = useMemo(() => parseVideo(cfg.video), [cfg.video]);
  const live = slides.filter((s) => s.status === 'published');
  const previewImg = live[0]?.image;

  async function slideAction(body: Record<string, unknown>, key: number | 'add') {
    setBusy(key);
    try {
      const r = await api<{ slides: HeroSlideRow[] }>('/api/erp/hero', { method: 'POST', body });
      setSlides(r.slides);
      router.refresh();
      return true;
    } catch (e) {
      toast((e as Error).message, 'error');
      return false;
    } finally { setBusy(null); }
  }

  async function save() {
    setSaving(true); setErrors({});
    try {
      await api('/api/erp/hero', { method: 'PUT', body: { ...cfg, ...texts } });
      toast('Hero saved. The homepage is updated.');
      router.refresh();
    } catch (e) {
      const err = e as Error & { details?: Record<string, string> };
      if (err.details && typeof err.details === "object") setErrors(err.details);
      toast(err.message, 'error');
    } finally { setSaving(false); }
  }

  const heading = lang === 'bn' ? texts.heading_bn : texts.heading_en || texts.heading_bn;
  const sub = lang === 'bn' ? texts.sub_bn : texts.sub_en || texts.sub_bn;
  const badge = (lang === 'bn' ? cfg.badge_bn : cfg.badge_en) || (lang === 'bn' ? 'ভ্রমণচক্র • ঢাকা, বাংলাদেশ' : 'Welcome to VromonChokro • Dhaka, Bangladesh');

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0 space-y-6">
        {/* Live preview */}
        <section aria-label="Preview" className="overflow-hidden rounded-2xl border border-ink-100 bg-white">
          <div className="flex items-center justify-between border-b border-ink-100 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-ink-500">
            Preview
            <span className="inline-flex rounded-full bg-sand-100 p-0.5">
              {(['bn', 'en'] as const).map((l) => (
                <button key={l} type="button" onClick={() => setLang(l)} className={cn('rounded-full px-3 py-1 normal-case', lang === l ? 'bg-white text-forest-800 shadow-sm' : 'text-ink-500')}>{l === 'bn' ? 'বাংলা' : 'English'}</button>
              ))}
            </span>
          </div>
          <div className="relative isolate grid aspect-[16/8] place-items-center overflow-hidden bg-forest-950 px-6 text-center text-white" data-testid="hero-preview">
            {cfg.mode === 'video' && vid ? <HeroVideoBg video={vid} poster={heroPoster(cfg, previewImg)} className="-z-20" />
              : previewImg ? <CImage src={previewImg} alt="" fill sizes="900px" className="-z-20 object-cover" /> : null}
            <div className="absolute inset-0 -z-10 bg-gradient-to-b from-forest-950/60 via-forest-950/45 to-forest-950/70" style={{ opacity: Math.min(1, cfg.overlay / 45) }} />
            {cfg.overlay > 45 ? <div className="absolute inset-0 -z-10 bg-forest-950" style={{ opacity: (cfg.overlay - 45) / 100 }} /> : null}
            <div>
              {cfg.show_badge ? <p className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-3 py-1 text-[11px] font-medium backdrop-blur"><span className="size-1 rounded-full bg-ember-500" />{badge}</p> : null}
              {cfg.show_heading ? <p className="mx-auto max-w-xl text-2xl font-bold leading-tight drop-shadow md:text-4xl">{heading}</p> : null}
              {cfg.show_sub && sub ? <p className="mx-auto mt-2 max-w-lg text-xs text-white/85 md:text-sm">{sub}</p> : null}
              {cfg.show_search ? <div className="mx-auto mt-5 h-10 max-w-md rounded-xl bg-white/95 shadow-lg" aria-hidden /> : null}
              {cfg.show_dots && cfg.mode === 'photos' && live.length > 1 ? <div className="mt-4 flex justify-center gap-1.5">{live.map((s, n) => <i key={s.id} className={cn('h-1 rounded-full', n ? 'w-1 bg-white/60' : 'w-5 bg-ember-600')} />)}</div> : null}
            </div>
          </div>
        </section>

        <Card title="Background">
          <div role="radiogroup" aria-label="Background" className="grid gap-3 sm:grid-cols-2">
            {([['photos', 'Sliding photos', 'Several photos crossfade one after another.', Images], ['video', 'Cinematic video', 'One muted drone video loops behind the text.', Clapperboard]] as const).map(([v, l, d, Icon]) => (
              <button key={v} type="button" role="radio" aria-checked={cfg.mode === v} onClick={() => set('mode', v)}
                className={cn('flex items-start gap-3 rounded-xl border-2 p-4 text-left transition', cfg.mode === v ? 'border-forest-600 bg-forest-50' : 'border-ink-100 hover:border-forest-200')}>
                <span className={cn('grid size-10 shrink-0 place-items-center rounded-lg', cfg.mode === v ? 'bg-forest-800 text-white' : 'bg-sand-100 text-ink-500')}><Icon className="size-5" /></span>
                <span><b className="block text-ink-900">{l}</b><span className="text-sm text-ink-500">{d}</span></span>
              </button>
            ))}
          </div>
          {errors.mode ? <p className="mt-2 text-sm text-ember-700">{errors.mode}</p> : null}

          {cfg.mode === 'photos' ? (
            <div className="mt-6">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-ink-500"><b className="text-ink-900">{live.length}</b> of {slides.length} photos shown. Wide photos (at least 1600px) look best.</p>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-2 text-sm text-ink-700">Each photo
                    <select className={cn(inputCls, 'w-auto py-1.5')} value={cfg.speed} onChange={(e) => set('speed', Number(e.target.value))} aria-label="Seconds per photo">
                      {[4, 5, 6.5, 8, 10, 12].map((n) => <option key={n} value={n}>{n} s</option>)}
                    </select>
                  </label>
                  <button type="button" className={btn.primary} onClick={() => setPick('slides')} disabled={busy === 'add'}>{busy === 'add' ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}Add photos</button>
                </div>
              </div>
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="hero-slides">
                {slides.map((s, n) => (
                  <li key={s.id} data-slide={s.id} className={cn('overflow-hidden rounded-xl border border-ink-100 bg-white', s.status !== 'published' && 'opacity-60')}>
                    <div className="relative aspect-[16/9] bg-sand-200">
                      <CImage src={s.image} alt="" fill sizes="300px" className="object-cover" />
                      <span className="absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-xs font-semibold text-white">{n + 1}</span>
                      <div className="absolute right-2 top-2 flex gap-1">
                        <button type="button" className="grid size-8 place-items-center rounded-full bg-white/90 text-ink-900 shadow hover:bg-white disabled:opacity-40" aria-label={`Move ${s.title_en || s.title_bn} earlier`} disabled={!n || busy === s.id} onClick={() => slideAction({ action: 'move', id: s.id, dir: 'up' }, s.id)}><ArrowUp className="size-4" /></button>
                        <button type="button" className="grid size-8 place-items-center rounded-full bg-white/90 text-ink-900 shadow hover:bg-white disabled:opacity-40" aria-label={`Move ${s.title_en || s.title_bn} later`} disabled={n === slides.length - 1 || busy === s.id} onClick={() => slideAction({ action: 'move', id: s.id, dir: 'down' }, s.id)}><ArrowDown className="size-4" /></button>
                      </div>
                    </div>
                    <div className="space-y-2 p-3">
                      <input className={cn(inputCls, 'py-1.5 text-sm')} defaultValue={s.title_bn} aria-label="Place name (Bangla)" placeholder="জায়গার নাম"
                        onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== s.title_bn) slideAction({ action: 'title', id: s.id, title_bn: v, title_en: s.title_en }, s.id); }} />
                      <input className={cn(inputCls, 'py-1.5 text-sm')} defaultValue={s.title_en || ''} aria-label="Place name (English)" placeholder="Place name"
                        onBlur={(e) => { const v = e.target.value.trim(); if (v !== (s.title_en || '')) slideAction({ action: 'title', id: s.id, title_bn: s.title_bn, title_en: v }, s.id); }} />
                      <div className="flex items-center justify-between">
                        <EyeToggle on={s.status === 'published'} label={`photo ${s.title_en || s.title_bn}`} onChange={() => slideAction({ action: 'toggle', id: s.id }, s.id)} />
                        <button type="button" className={btn.ghost} aria-label={`Delete photo ${s.title_en || s.title_bn}`} disabled={busy === s.id}
                          onClick={() => { if (confirm('Delete this photo from the hero?')) slideAction({ action: 'delete', id: s.id }, s.id); }}><Trash2 className="size-4" /></button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              {!slides.length ? <p className="rounded-lg border border-dashed border-ink-100 p-6 text-center text-sm text-ink-500">No photos yet. Click Add photos.</p> : null}
            </div>
          ) : (
            <div className="mt-6 space-y-5">
              <div>
                <label htmlFor="hero-video" className="mb-1 block text-sm font-semibold text-ink-900">Video</label>
                <div className="flex flex-wrap gap-2">
                  <div className="relative min-w-0 flex-1">
                    <Link2 className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-300" />
                    <input id="hero-video" className={cn(inputCls, 'pl-9')} value={cfg.video} onChange={(e) => { set('video', e.target.value); setErrors((x) => ({ ...x, video: '' })); }} aria-invalid={!!errors.video}
                      placeholder="https://www.youtube.com/watch?v=…  or  https://…/drone.mp4" />
                  </div>
                  <button type="button" className={btn.secondary} onClick={() => setPick('video')}><Upload className="size-4" />Upload or choose</button>
                </div>
                {errors.video ? <p className="mt-1 text-sm text-ember-700">{errors.video}</p>
                  : cfg.video ? <p className={cn('mt-1 text-sm', vid ? 'text-forest-700' : 'text-ember-700')} data-testid="hero-video-kind">{vid ? `${vid.kind === 'youtube' ? 'YouTube' : 'Video file'}: plays muted, loops, covers the whole section.` : vidInfo ? `${vidInfo.label} videos cannot play as a background. Use YouTube, Cloudinary or an .mp4 file.` : 'This link is not a video we can play.'}</p>
                  : <p className="mt-1 text-sm text-ink-500">Paste a YouTube or any .mp4 / Cloudinary link, or upload a file up to 200 MB. Landscape drone footage, 20 to 60 seconds, without sound works best. For big files YouTube is the fastest for visitors.</p>}
              </div>
              <div>
                <p className="mb-1 text-sm font-semibold text-ink-900">Cover picture while the video loads</p>
                <div className="flex items-center gap-3">
                  <div className="relative aspect-video w-40 overflow-hidden rounded-lg bg-sand-200">
                    {heroPoster(cfg, previewImg) ? <CImage src={heroPoster(cfg, previewImg)!} alt="" fill sizes="160px" className="object-cover" /> : null}
                  </div>
                  <div className="space-y-2">
                    <button type="button" className={btn.secondary} onClick={() => setPick('poster')}><Film className="size-4" />{cfg.poster ? 'Change' : 'Choose picture'}</button>
                    {cfg.poster ? <button type="button" className={cn(btn.ghost, 'text-sm')} onClick={() => set('poster', '')}><X className="size-4" />Use automatic</button> : <p className="text-xs text-ink-500">Automatic: the YouTube thumbnail or the first photo.</p>}
                  </div>
                </div>
                {errors.poster ? <p className="mt-1 text-sm text-ember-700">{errors.poster}</p> : null}
              </div>
            </div>
          )}

          <label className="mt-6 block">
            <span className="flex items-center justify-between text-sm font-semibold text-ink-900">Darkness over the picture <span className="font-normal text-ink-500">{cfg.overlay}%</span></span>
            <input type="range" min={0} max={80} step={5} value={cfg.overlay} onChange={(e) => set('overlay', Number(e.target.value))} className="mt-2 w-full accent-forest-700" aria-label="Darkness over the picture" />
            <span className="text-xs text-ink-500">Darker keeps white text easy to read on bright footage.</span>
          </label>
        </Card>
      </div>

      <div className="space-y-6">
        <Card title="Text on the hero">
          <div className="space-y-5">
            <div className="space-y-2" data-text="badge">
              <div className="flex items-center justify-between"><b className="text-sm text-ink-900">Small badge</b><EyeToggle on={cfg.show_badge} label="small badge" onChange={(v) => set('show_badge', v)} /></div>
              <input className={inputCls} value={cfg.badge_bn} onChange={(e) => set('badge_bn', e.target.value)} placeholder="ভ্রমণচক্র • ঢাকা, বাংলাদেশ" aria-label="Badge (Bangla)" />
              <input className={inputCls} value={cfg.badge_en} onChange={(e) => set('badge_en', e.target.value)} placeholder="Welcome to VromonChokro • Dhaka, Bangladesh" aria-label="Badge (English)" />
            </div>
            <div className="space-y-2" data-text="heading">
              <div className="flex items-center justify-between"><b className="text-sm text-ink-900">Headline</b><EyeToggle on={cfg.show_heading} label="headline" onChange={(v) => set('show_heading', v)} /></div>
              <input className={inputCls} value={texts.heading_bn} onChange={(e) => setTexts({ ...texts, heading_bn: e.target.value })} aria-label="Headline (Bangla)" aria-invalid={!!errors.heading_bn} />
              <input className={inputCls} value={texts.heading_en} onChange={(e) => setTexts({ ...texts, heading_en: e.target.value })} aria-label="Headline (English)" />
              {errors.heading_bn ? <p className="text-sm text-ember-700">{errors.heading_bn}</p> : !cfg.show_heading ? <p className="text-xs text-ink-500">Hidden from view, still read by Google and screen readers.</p> : null}
            </div>
            <div className="space-y-2" data-text="sub">
              <div className="flex items-center justify-between"><b className="text-sm text-ink-900">Subheadline</b><EyeToggle on={cfg.show_sub} label="subheadline" onChange={(v) => set('show_sub', v)} /></div>
              <textarea className={inputCls} rows={2} value={texts.sub_bn} onChange={(e) => setTexts({ ...texts, sub_bn: e.target.value })} aria-label="Subheadline (Bangla)" />
              <textarea className={inputCls} rows={2} value={texts.sub_en} onChange={(e) => setTexts({ ...texts, sub_en: e.target.value })} aria-label="Subheadline (English)" />
            </div>
            <div className="flex items-center justify-between border-t border-ink-100 pt-4"><b className="text-sm text-ink-900">Search box</b><EyeToggle on={cfg.show_search} label="search box" onChange={(v) => set('show_search', v)} /></div>
            <div className="flex items-center justify-between"><b className="text-sm text-ink-900">Photo dots</b><EyeToggle on={cfg.show_dots} label="photo dots" onChange={(v) => set('show_dots', v)} /></div>
          </div>
        </Card>
        <div className="sticky bottom-4">
          <button type="button" className={cn(btn.primary, 'w-full py-3 text-base shadow-lg')} onClick={save} disabled={saving}>{saving ? <Loader2 className="size-4 animate-spin" /> : null}Save hero</button>
          <p className="mt-2 text-center text-xs text-ink-500">Photo changes (add, hide, order) save at once. Everything else saves with this button.</p>
        </div>
      </div>

      <MediaPicker
        kind={pick === 'video' ? 'video' : 'image'}
        multiple={pick === 'slides'}
        open={!!pick}
        onClose={() => setPick(null)}
        onPick={(ps) => {
          if (pick === 'slides') slideAction({ action: 'add', images: ps }, 'add');
          else if (pick === 'video' && ps[0]) { set('video', ps[0]); set('mode', 'video'); }
          else if (pick === 'poster' && ps[0]) set('poster', ps[0]);
        }}
      />
    </div>
  );
}
