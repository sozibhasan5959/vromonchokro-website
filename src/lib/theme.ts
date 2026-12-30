/**
 * Site colour themes (ERP > Customize). The whole site is built on two Tailwind colour scales:
 * "forest" (brand navy from the logo: header, footer, headings, links) and "ember" (call-to-action buttons, prices).
 * A theme only re-points those CSS variables, so every page follows without code changes.
 * Pure: safe on server and client.
 */
export type ThemePreset = { key: string; name: string; primary: string; accent: string };

export const THEME_PRESETS: ThemePreset[] = [
  { key: 'logo', name: 'Logo navy (brand)', primary: '#1d2142', accent: '#ed1c24' },
  { key: 'forest', name: 'Forest green', primary: '#114433', accent: '#d7141a' },
  { key: 'river', name: 'River blue', primary: '#0f4459', accent: '#c4402a' },
  { key: 'tea', name: 'Tea garden', primary: '#2f5233', accent: '#c2410c' },
  { key: 'royal', name: 'Royal night', primary: '#252a6b', accent: '#b45309' },
  { key: 'sundarban', name: 'Sundarban mangrove', primary: '#1e4d45', accent: '#b45309' },
  { key: 'clay', name: 'Terracotta', primary: '#5b2a1e', accent: '#c81d25' },
  { key: 'charcoal', name: 'Charcoal & lime', primary: '#1f2a30', accent: '#15803d' },
  { key: 'plum', name: 'Plum', primary: '#4a1d4f', accent: '#e11d48' },
];

export type Customize = {
  theme: string;
  primary: string;
  accent: string;
  book_label_bn: string;
  book_label_en: string;
  book_url: string;
  track_label_bn: string;
  track_label_en: string;
  show_track: boolean;
  /** What the Support button offers. */
  support_ai: boolean;
  support_call: boolean;
  support_messenger: boolean;
  support_whatsapp: boolean;
};

const HEX = /^#[0-9a-f]{6}$/i;
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

const on = (v: unknown) => (typeof v === 'boolean' ? v : true);

export function customizeConfig(raw: unknown): Customize {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  // "forest" was the default before the logo colours; a saved default now follows the logo.
  const legacyDefault = r.theme === 'forest' && !r.theme_chosen;
  const preset = legacyDefault ? THEME_PRESETS[0] : THEME_PRESETS.find((p) => p.key === r.theme);
  const custom = r.theme === 'custom' && HEX.test(String(r.primary)) && HEX.test(String(r.accent));
  const base = custom ? { primary: String(r.primary).toLowerCase(), accent: String(r.accent).toLowerCase() } : preset || THEME_PRESETS[0];
  const url = str(r.book_url, 300);
  return {
    theme: custom ? 'custom' : preset?.key || 'logo',
    primary: base.primary,
    accent: base.accent,
    book_label_bn: str(r.book_label_bn, 40),
    book_label_en: str(r.book_label_en, 40),
    book_url: /^\/(?!\/)\S*$/.test(url) || /^https:\/\/\S+$/.test(url) ? url : '',
    track_label_bn: str(r.track_label_bn, 40),
    track_label_en: str(r.track_label_en, 40),
    show_track: on(r.show_track),
    support_ai: on(r.support_ai),
    support_call: on(r.support_call),
    support_messenger: on(r.support_messenger),
    support_whatsapp: on(r.support_whatsapp),
  };
}

const toRgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (c: number[]) => `#${c.map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('')}`;
const mix = (h: string, to: 'w' | 'b', t: number) => toHex(toRgb(h).map((x) => x + ((to === 'w' ? 255 : 0) - x) * t));

function luminance(h: string) {
  const [r, g, b] = toRgb(h).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** Contrast of white text on this colour (WCAG ratio). */
export const whiteContrast = (h: string) => 1.05 / (luminance(h) + 0.05);

/** The logo theme, exactly as in globals.css (navy #1D2142 and red #ED1C24 from the logo file). */
const BRAND = {
  forest: { 950: '#121530', 900: '#1d2142', 800: '#272c57', 700: '#343a70', 600: '#454c8c', 200: '#c6c9e1', 100: '#e2e4f1', 50: '#f1f2f8' },
  ember: { 700: '#c4141b', 600: '#ed1c24', 500: '#f13a41', 50: '#fdeced' },
};

/** Brand and accent scales derived from the two picked colours. */
export function themeScales(primary: string, accent: string) {
  if (primary === THEME_PRESETS[0].primary && accent === THEME_PRESETS[0].accent) return BRAND;
  return {
    forest: {
      950: mix(primary, 'b', 0.55), 900: mix(primary, 'b', 0.3), 800: primary, 700: mix(primary, 'w', 0.12),
      600: mix(primary, 'w', 0.26), 200: mix(primary, 'w', 0.72), 100: mix(primary, 'w', 0.85), 50: mix(primary, 'w', 0.93),
    },
    ember: { 700: mix(accent, 'b', 0.18), 600: accent, 500: mix(accent, 'w', 0.1), 50: mix(accent, 'w', 0.93) },
  };
}

/** CSS that re-points the site colours, or '' for the brand (logo) theme defined in globals.css. */
export function themeCss(c: Customize): string {
  if (c.theme === 'logo') return '';
  const s = themeScales(c.primary, c.accent);
  const vars = [
    ...Object.entries(s.forest).map(([k, v]) => `--color-forest-${k}:${v}`),
    ...Object.entries(s.ember).map(([k, v]) => `--color-ember-${k}:${v}`),
  ];
  return `:root{${vars.join(';')}}`;
}
