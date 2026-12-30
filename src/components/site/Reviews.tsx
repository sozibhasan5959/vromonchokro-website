import { Quote, Star } from 'lucide-react';
import { memoryMedia } from './Memories';
import { cn } from '@/lib/cn';
import { pick, type Locale } from '@/lib/i18n';
import type { Dict } from '@/lib/dictionary';
import type { Row } from '@/lib/repos/content';

export type Review = { id: string; text: string; name: string; trip: string; rating: number; source: string; url: string };

/** Reviews typed in the ERP first, then the approved text reviews guests wrote on the website. */
export function allReviews(testimonials: Row[], memories: Row[], locale: Locale): Review[] {
  const own = testimonials.map((r) => ({
    id: `t${r.id}`, text: pick(r, 'quote', locale), name: r.name || '', trip: r.tour_label || '', rating: Number(r.rating) || 0,
    source: String(r.source || ''), url: typeof r.source_url === 'string' && /^https:\/\//.test(r.source_url) ? r.source_url : '',
  }));
  const guests = memories.filter((m) => isTextReview(m)).map((m) => ({ id: `m${m.id}`, text: String(m.story), name: m.name || '', trip: m.trip || '', rating: Number(m.rating) || 0, source: '', url: '' }));
  return [...own, ...guests].filter((r) => r.text);
}
export const isTextReview = (m: Row) => !!m.story && !m.social_url && !memoryMedia(m).length;

export function Stars({ n, t, className }: { n: number; t: Dict; className?: string }) {
  if (n < 1) return null;
  return (
    <p className={cn('flex gap-0.5 text-ember-500', className)} role="img" aria-label={t.ratingOf.replace('{n}', String(n))}>
      {[1, 2, 3, 4, 5].map((i) => <Star key={i} aria-hidden className={cn('size-4', i <= n ? 'fill-current' : 'text-sand-300')} />)}
    </p>
  );
}

export function ReviewCard({ r, t, className }: { r: Review; t: Dict; className?: string }) {
  const site = r.source === 'google' ? 'Google' : r.source === 'facebook' ? 'Facebook' : (() => { try { return new URL(r.url).hostname.replace(/^www\./, ''); } catch { return ''; } })();
  return (
    <figure data-testid="review" className={cn('flex h-full flex-col rounded-2xl border border-sand-200 bg-white p-6', className)}>
      <div className="flex items-center justify-between gap-3"><Quote aria-hidden className="size-7 text-ember-500" /><Stars n={r.rating} t={t} /></div>
      <blockquote className="mt-3 whitespace-pre-line text-[1.05rem] leading-relaxed text-ink-700">{r.text}</blockquote>
      <figcaption className="mt-auto pt-5">
        <span className="block font-bold text-forest-950">{r.name || t.guest}</span>
        {r.trip ? <span className="block text-sm text-ink-500">{r.trip}</span> : null}
        {r.url ? <a href={r.url} target="_blank" rel="noopener noreferrer nofollow" className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-forest-800 underline-offset-4 hover:underline">{t.readReview.replace('{name}', site)}<span aria-hidden>↗</span></a> : null}
      </figcaption>
    </figure>
  );
}
