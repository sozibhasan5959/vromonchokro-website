// What a visitor meets first: the logo animation and the popup (ERP > Logo animation & popup).
// Stored in the `appearance` settings; everything is read through here so odd or old values can never break the site.
export type IntroMode = 'every_load' | 'session' | 'off';
export type IntroStyle = 'full' | 'walk' | 'simple';
export type PopupMode = 'auto' | 'picks' | 'offer' | 'off';
export type PopupRepeat = 'visit' | 'day' | 'every';
export type Where = 'all' | 'home';

export type Welcome = {
  intro_mode: IntroMode; intro_seconds: number; intro_style: IntroStyle; intro_pages: Where;
  popup_mode: PopupMode;
  /** null = never chosen: 8 seconds for an offer, 12 for the package cards. 0 = until the visitor closes it. */
  popup_seconds: number | null;
  popup_delay: number; popup_repeat: PopupRepeat; popup_pages: Where;
};

export const LIMITS = { intro: { min: 1, max: 15 }, popup: { min: 3, max: 120 }, delay: { min: 0, max: 60 } };
export const HOME_PATH = '^/(bn|en)?/?$';

const one = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);
const num = (v: unknown, min: number, max: number): number | null => {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null;
};

export function welcomeConfig(raw: unknown): Welcome {
  const a = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const secs = num(a.popup_seconds, 0, LIMITS.popup.max);
  return {
    intro_mode: one(a.intro_mode, ['every_load', 'session', 'off'], 'every_load'),
    intro_seconds: num(a.intro_seconds, LIMITS.intro.min, LIMITS.intro.max) ?? 3,
    intro_style: one(a.intro_style, ['full', 'walk', 'simple'], 'full'),
    intro_pages: one(a.intro_pages, ['all', 'home'], 'all'),
    popup_mode: one(a.popup_mode, ['auto', 'picks', 'offer', 'off'], 'auto'),
    popup_seconds: secs == null ? null : secs === 0 ? 0 : Math.max(LIMITS.popup.min, secs),
    popup_delay: num(a.popup_delay, LIMITS.delay.min, LIMITS.delay.max) ?? 0.5,
    popup_repeat: one(a.popup_repeat, ['visit', 'day', 'every'], 'visit'),
    popup_pages: one(a.popup_pages, ['all', 'home'], 'all'),
  };
}
