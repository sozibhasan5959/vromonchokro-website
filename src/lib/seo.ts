import 'server-only';
import type { Metadata } from 'next';
import { getPageSeo, getSettings } from './repos/content';
import { lp, type Locale } from './i18n';

/** Always returns a valid absolute origin, even if SITE_URL was typed without https:// or with a path. */
export function siteUrl(seo?: { site_url?: string }) {
  for (const raw of [process.env.SITE_URL, seo?.site_url, 'https://vromonchokro.com']) {
    const v = (raw || '').trim();
    if (!v) continue;
    try {
      return new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`).origin;
    } catch {
      /* try the next candidate */
    }
  }
  return 'https://vromonchokro.com';
}

export function absUrl(base: string, path: string | null | undefined) {
  if (!path) return undefined;
  return /^https?:\/\//.test(path) ? path : `${base}${path.startsWith('/') ? '' : '/'}${path}`;
}

type Input = {
  locale: Locale;
  path: string; // locale-neutral path, e.g. "/tours/sajek"
  title?: string | null;
  description?: string | null;
  image?: string | null;
  pageKey?: string; // page_seo row to use as defaults
  /** Used when the page_seo row is missing or empty, so a page never falls back to the home title. */
  fallback?: { title: string; description?: string };
  type?: 'website' | 'article';
  noindex?: boolean;
};

export async function buildMetadata(i: Input): Promise<Metadata> {
  const s = await getSettings();
  const seo = s.seo || {};
  const page = i.pageKey ? await getPageSeo(i.pageKey) : null;
  const base = siteUrl(seo);
  const loc = i.locale;
  const pageTitle = i.title || (page && (page[`title_${loc}`] || page[`title_${loc === 'bn' ? 'en' : 'bn'}`])) || i.fallback?.title || null;
  const title = pageTitle
    ? String(seo[`title_template_${loc}`] || '%s').replace('%s', pageTitle)
    : seo[`default_title_${loc}`] || 'VromonChokro';
  const description =
    (i.description || (page && page[`description_${loc}`]) || i.fallback?.description || seo[`default_description_${loc}`] || '').slice(0, 300);
  const image = absUrl(base, i.image || page?.og_image || seo.og_image);
  const canonical = `${base}${lp(loc, i.path)}`;
  return {
    title: { absolute: title },
    description,
    metadataBase: new URL(base),
    alternates: {
      canonical,
      languages: { 'bn-BD': `${base}${lp('bn', i.path)}`, en: `${base}${lp('en', i.path)}`, 'x-default': `${base}${lp('en', i.path)}` },
    },
    openGraph: {
      title,
      description,
      url: canonical,
      siteName: loc === 'bn' ? s.business?.name_bn : s.business?.name_en,
      locale: loc === 'bn' ? 'bn_BD' : 'en_US',
      type: i.type || 'website',
      images: image ? [{ url: image }] : undefined,
    },
    twitter: { card: 'summary_large_image', title, description, images: image ? [image] : undefined },
    robots: i.noindex || seo.robots_noindex ? { index: false, follow: false } : undefined,
  };
}

/** Plain-text excerpt from HTML for meta descriptions. */
export function excerpt(html: string | null | undefined, max = 160): string {
  const text = (html || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max - 1).replace(/\s+\S*$/, '')}…` : text;
}
