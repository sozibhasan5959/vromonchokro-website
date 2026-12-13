'use client';
import { useEffect, useRef, useState } from 'react';
import { ExternalLink, Play, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { VideoInfo } from '@/lib/video';
import { CImage } from './CImage';

/**
 * Click-to-play video. Nothing from YouTube/Facebook/TikTok loads until the visitor presses play,
 * so the page stays fast. Direct files (uploads, Cloudinary) use the native player.
 */
export function VideoPlayer({ video, poster, title, playLabel, className }: { video: VideoInfo; poster?: string | null; title: string; playLabel: string; className?: string }) {
  const [on, setOn] = useState(false);
  const cover = poster || video.thumb;
  return (
    <div className={cn('relative overflow-hidden bg-forest-950', className)}>
      {on ? (
        video.platform === 'file' ? (
          <video src={video.embed} controls autoPlay playsInline className="absolute inset-0 size-full bg-black object-contain" />
        ) : (
          <iframe src={video.embed} title={title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write" allowFullScreen className="absolute inset-0 size-full border-0" />
        )
      ) : (
        <button type="button" onClick={() => (video.embed ? setOn(true) : window.open(video.original, '_blank', 'noopener'))} className="group absolute inset-0 size-full text-left" aria-label={`${playLabel}: ${title}`}>
          {cover ? <CImage src={cover} alt="" fill sizes="(min-width:1024px) 1100px, 100vw" className="object-cover transition-transform duration-[1.2s] group-hover:scale-[1.03]" /> :
            video.platform === 'file' ? <video src={`${video.embed}#t=0.5`} preload="metadata" muted playsInline className="absolute inset-0 size-full object-cover" /> : <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,#1d5a44,#071f17)]" />}
          <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-black/10" />
          <span aria-hidden className="absolute left-1/2 top-1/2 grid size-20 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/95 text-ember-600 shadow-2xl ring-8 ring-white/25 transition group-hover:scale-110 md:size-24">
            <span className="absolute inset-0 animate-ping rounded-full bg-white/30 [animation-duration:2.2s]" />
            <Play className="relative ml-1 size-8 fill-current md:size-10" />
          </span>
        </button>
      )}
    </div>
  );
}

/** Portrait tile that opens the reel in a lightbox. */
export function ReelTile({ video, poster, title, caption, closeLabel, openLabel, className }: { video: VideoInfo; poster?: string | null; title: string; caption?: string; closeLabel: string; openLabel: string; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => { const d = ref.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);
  const cover = poster || video.thumb;
  const canEmbed = Boolean(video.embed);
  return (
    <>
      <button type="button" data-testid="reel-tile" onClick={() => (canEmbed ? setOpen(true) : window.open(video.original, '_blank', 'noopener'))}
        className={cn('group relative block aspect-[9/16] w-full overflow-hidden rounded-xl bg-forest-900 text-left text-white', className)} aria-label={title || video.label}>
        {cover ? <CImage src={cover} alt="" fill sizes="(min-width:1024px) 16vw, 50vw" className="object-cover transition-transform duration-700 group-hover:scale-105" /> :
          video.platform === 'file' ? <video src={`${video.embed}#t=0.5`} preload="metadata" muted playsInline className="absolute inset-0 size-full object-cover" /> : <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,#1d5a44,#071f17)]" />}
        <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/20" />
        <span className="absolute left-2.5 top-2.5 rounded-full bg-black/45 px-2 py-0.5 text-[11px] font-semibold backdrop-blur">{video.label}</span>
        <span aria-hidden className="absolute left-1/2 top-1/2 grid size-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-ember-600 shadow-lg transition group-hover:scale-110"><Play className="ml-0.5 size-5 fill-current" /></span>
        {title || caption ? <span className="absolute inset-x-3 bottom-3"><span className="line-clamp-2 text-sm font-semibold leading-snug">{title}</span>{caption ? <span className="mt-0.5 block truncate text-xs text-white/75">{caption}</span> : null}</span> : null}
      </button>
      {canEmbed ? (
        <dialog ref={ref} onClose={() => setOpen(false)} onClick={(e) => { if (e.target === ref.current) setOpen(false); }} className="m-auto max-h-[92vh] w-auto overflow-visible bg-transparent p-0 backdrop:bg-black/85">
          {open ? (
            <div className="relative">
              <div className={cn('relative overflow-hidden rounded-2xl bg-black', video.vertical || video.platform === 'instagram' || video.platform === 'tiktok' ? 'aspect-[9/16] h-[min(86vh,760px)]' : 'aspect-video w-[min(92vw,1100px)]')}>
                {video.platform === 'file' ? <video src={video.embed} controls autoPlay playsInline className="absolute inset-0 size-full object-contain" /> :
                  <iframe src={video.embed} title={title || video.label} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen className="absolute inset-0 size-full border-0 bg-white" />}
              </div>
              <div className="mt-3 flex items-center justify-between gap-3 text-sm text-white">
                <a href={video.original} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-semibold hover:underline">{openLabel.replace('{name}', video.label)}<ExternalLink aria-hidden className="size-3.5" /></a>
                <button type="button" onClick={() => setOpen(false)} className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 font-semibold hover:bg-white/25"><X aria-hidden className="size-4" />{closeLabel}</button>
              </div>
            </div>
          ) : null}
        </dialog>
      ) : null}
    </>
  );
}
