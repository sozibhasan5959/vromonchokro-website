import type { MetadataRoute } from 'next';
import { getSettings } from '@/lib/repos/content';
import { siteUrl } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export default async function robots(): Promise<MetadataRoute.Robots> {
  const s = await getSettings();
  const base = siteUrl(s.seo);
  // Staging switch in SEO settings: block everything until launch.
  if (s.seo?.robots_noindex) return { rules: { userAgent: '*', disallow: '/' } };
  // The ERP is deliberately not listed here: robots.txt is public, and it is kept out of search by the
  // X-Robots-Tag header (next.config.ts) and noindex metadata instead.
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/search'] },
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
