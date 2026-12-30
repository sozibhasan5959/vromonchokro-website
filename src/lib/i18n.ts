export const locales = ['bn', 'en'] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = 'en';

export function isLocale(v: string | undefined): v is Locale {
  return v === 'bn' || v === 'en';
}

/** Public URL for a path in a locale. English is the default and has no prefix. */
export function lp(locale: Locale, path: string): string {
  if (/^(https?:|mailto:|tel:|#)/.test(path)) return path;
  const p = path.startsWith('/') ? path : `/${path}`;
  if (locale === 'en') return p;
  return p === '/' ? '/bn' : `/bn${p}`;
}

/** Pick a localized column (`title_bn` / `title_en`), falling back to the other language when empty. */
export function pick(row: Record<string, unknown> | null | undefined, field: string, locale: Locale): string {
  if (!row) return '';
  const own = row[`${field}_${locale}`];
  if (typeof own === 'string' && own.trim()) return own;
  const other = row[`${field}_${locale === 'bn' ? 'en' : 'bn'}`];
  return typeof other === 'string' ? other : '';
}

/** True when the localized field had to fall back to the other language. */
export function isFallback(row: Record<string, unknown>, field: string, locale: Locale): boolean {
  const own = row[`${field}_${locale}`];
  return !(typeof own === 'string' && own.trim());
}

const bnDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
export function digits(value: string | number, locale: Locale): string {
  const s = String(value);
  return locale === 'bn' ? s.replace(/\d/g, (d) => bnDigits[Number(d)]) : s;
}

export function formatMoney(amount: number | string | null | undefined, currency: string, locale: Locale): string {
  if (amount === null || amount === undefined || amount === '') return '';
  const n = Number(amount);
  if (!Number.isFinite(n)) return '';
  const formatted = new Intl.NumberFormat('en-IN', { maximumFractionDigits: n % 1 ? 2 : 0 }).format(n);
  if (currency === 'BDT') return `৳${digits(formatted, locale)}`;
  if (currency === 'USD') return `$${digits(formatted, locale)}`;
  return `${currency} ${digits(formatted, locale)}`;
}

const monthsBn = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
const monthsEn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Formats a 'YYYY-MM-DD[ HH:MM:SS]' string (stored in Dhaka time) without timezone conversion. */
export function formatDate(value: string | null | undefined, locale: Locale, withTime = false): string {
  if (!value) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(value);
  if (!m) return value;
  const [, y, mo, d, hh, mm] = m;
  const month = (locale === 'bn' ? monthsBn : monthsEn)[Number(mo) - 1];
  let out = locale === 'bn' ? `${digits(Number(d), locale)} ${month} ${digits(y, locale)}` : `${Number(d)} ${month} ${y}`;
  if (withTime && hh) {
    const h = Number(hh);
    const h12 = h % 12 || 12;
    const ampm = locale === 'bn' ? (h < 12 ? 'সকাল' : h < 17 ? 'বিকেল' : 'রাত') : h < 12 ? 'AM' : 'PM';
    out += locale === 'bn' ? `, ${ampm} ${digits(h12, locale)}:${digits(mm!, locale)}` : `, ${h12}:${mm} ${ampm}`;
  }
  return out;
}

export function lines(text: string | null | undefined): string[] {
  return (text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
}

export function parseJson<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value !== 'string') return value as T;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

/** The line under a page title. It can be switched off per page (ERP > Page banners & SEO) and still reach Google as the description. */
export function pageIntro(seo: Record<string, unknown> | null | undefined, locale: Locale, fallback = '') {
  return seo && Number(seo.show_intro ?? 1) === 0 ? '' : pick(seo, 'description', locale) || fallback;
}
