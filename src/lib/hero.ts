import { parseVideo } from './video';

/**
 * Homepage hero settings (ERP > Hero section), stored in settings key "hero".
 * Headline and subheadline stay in home_sections (row "hero") so the Homepage builder shows the same text.
 * Pure: safe on server and client.
 */
export type HeroMode = 'photos' | 'video';
export type HeroConfig = {
  mode: HeroMode;
  video: string;
  poster: string;
  overlay: number;
  speed: number;
  show_badge: boolean;
  show_heading: boolean;
  show_sub: boolean;
  show_search: boolean;
  show_dots: boolean;
  badge_bn: string;
  badge_en: string;
};

export const HERO_DEFAULTS: HeroConfig = {
  mode: 'photos', video: '', poster: '', overlay: 45, speed: 6.5,
  show_badge: false, show_heading: true, show_sub: true, show_search: true, show_dots: true,
  badge_bn: '', badge_en: '',
};

const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
const num = (v: unknown, min: number, max: number, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) && v !== '' && v != null ? Math.min(max, Math.max(min, n)) : d;
};
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export function heroConfig(raw: unknown): HeroConfig {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    mode: r.mode === 'video' ? 'video' : 'photos',
    video: str(r.video, 500),
    poster: str(r.poster, 500),
    overlay: num(r.overlay, 0, 80, HERO_DEFAULTS.overlay),
    speed: num(r.speed, 3, 15, HERO_DEFAULTS.speed),
    show_badge: bool(r.show_badge, false),
    show_heading: bool(r.show_heading, true),
    show_sub: bool(r.show_sub, true),
    show_search: bool(r.show_search, true),
    show_dots: bool(r.show_dots, true),
    badge_bn: str(r.badge_bn, 160),
    badge_en: str(r.badge_en, 160),
  };
}

/** What the hero can play as a muted full-cover background. Facebook/Instagram/TikTok players cannot. */
export type HeroVideo = { kind: 'youtube'; id: string } | { kind: 'file'; src: string };

export function heroVideo(url: string | null | undefined): HeroVideo | null {
  const v = parseVideo(url);
  if (!v) return null;
  if (v.platform === 'youtube') {
    const id = /\/embed\/([\w-]{6,20})/.exec(v.embed)?.[1];
    return id ? { kind: 'youtube', id } : null;
  }
  if (v.platform === 'file') return { kind: 'file', src: v.embed };
  return null;
}

/** Poster shown while the video loads (and instead of it for reduced-motion visitors). */
export function heroPoster(cfg: HeroConfig, firstSlide?: string | null): string | null {
  if (cfg.poster) return cfg.poster;
  const v = heroVideo(cfg.video);
  if (v?.kind === 'youtube') return `https://i.ytimg.com/vi/${v.id}/maxresdefault.jpg`;
  const p = parseVideo(cfg.video);
  return p?.thumb || firstSlide || null;
}
