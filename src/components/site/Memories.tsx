import { ExternalLink, Images, MapPin, Quote, Star } from 'lucide-react';
import { Img } from './Img';
import { ReelTile } from './VideoPlayer';
import { parseJson, type Locale } from '@/lib/i18n';
import { parseVideo } from '@/lib/video';
import type { Dict } from '@/lib/dictionary';
import type { Row } from '@/lib/repos/content';
import { cn } from '@/lib/cn';

type Media = { type: 'image' | 'video'; url: string };
const hostLabel = (u: string) => { try { const h = new URL(u).hostname.replace(/^(www|m|web)\./, ''); return h.charAt(0).toUpperCase() + h.split('.')[0].slice(1); } catch { return 'link'; } };

export const memoryMedia = (m: Row): Media[] => parseJson<Media[]>(m.media_json, []).filter((x) => x && typeof x.url === 'string');

/**
 * One guest memory: photos (open in the page lightbox), an uploaded video or a social reel, and the story.
 * Must sit inside a <LightboxScope> for photos to zoom.
 */
export function MemoryCard({ m, t, compact, className }: { m: Row; locale: Locale; t: Dict; compact?: boolean; className?: string }) {
  const media = memoryMedia(m);
  const photos = media.filter((x) => x.type === 'image');
  const file = media.find((x) => x.type === 'video');
  const social = parseVideo(m.social_url);
  const video = file ? parseVideo(file.url) : social;
  const who = [m.name, m.location].filter(Boolean).join(' · ');
  return (
    <article data-testid="memory-card" className={cn('break-inside-avoid overflow-hidden rounded-2xl border border-sand-200 bg-white shadow-sm', className)}>
      {video ? (
        <ReelTile video={video} poster={photos[0]?.url} title={m.trip || ''} caption={who} closeLabel={t.close} openLabel={t.openOn} className="rounded-none" />
      ) : photos.length ? (
        <button type="button" data-zoom={photos[0].url} data-zoom-alt={m.trip || m.name} className="group relative block w-full cursor-zoom-in" aria-label={m.trip || m.name}>
          <Img src={photos[0].url} alt={m.trip || m.name} sizes="(min-width:1024px) 25vw, (min-width:640px) 50vw, 100vw" className={compact ? 'aspect-[4/5]' : 'aspect-[4/5]'} imgClassName="transition-transform duration-700 group-hover:scale-105" />
          {photos.length > 1 ? <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-black/50 px-2 py-0.5 text-xs font-semibold text-white backdrop-blur"><Images aria-hidden className="size-3.5" />{photos.length}</span> : null}
        </button>
      ) : null}
      {/* Further photos join the same lightbox. */}
      {photos.length > (video ? 0 : 1) && !compact ? (
        <div className="grid grid-cols-4 gap-1 p-1">
          {photos.slice(video ? 0 : 1, video ? 4 : 5).map((p) => (
            <button key={p.url} type="button" data-zoom={p.url} data-zoom-alt={m.trip || m.name} className="relative aspect-square cursor-zoom-in overflow-hidden rounded-md" aria-label={m.trip || m.name}>
              <Img src={p.url} alt="" sizes="120px" className="size-full" />
            </button>
          ))}
        </div>
      ) : null}
      <div className="space-y-2 p-4">
        {Number(m.rating) >= 1 ? (
          <p data-testid="memory-rating" className="flex gap-0.5 text-ember-500" role="img" aria-label={t.ratingOf.replace('{n}', String(m.rating))}>
            {[1, 2, 3, 4, 5].map((n) => <Star key={n} aria-hidden className={cn('size-4', n <= Number(m.rating) ? 'fill-current' : 'text-sand-300')} />)}
          </p>
        ) : null}
        {m.story && !compact ? <p className="flex gap-2 text-sm leading-relaxed text-ink-700"><Quote aria-hidden className="mt-0.5 size-4 shrink-0 text-ember-500" /><span className="line-clamp-5">{m.story}</span></p> : null}
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-forest-950">{m.name}</p>
            {m.trip || m.location ? <p className="flex items-center gap-1 truncate text-xs text-ink-500"><MapPin aria-hidden className="size-3 shrink-0" />{[m.trip, m.location].filter(Boolean).join(' · ')}</p> : null}
          </div>
          {m.social_url && !social ? <a href={m.social_url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-forest-700 hover:underline">{t.openOn.replace('{name}', hostLabel(m.social_url))}<ExternalLink aria-hidden className="size-3" /></a> : null}
        </div>
      </div>
    </article>
  );
}
