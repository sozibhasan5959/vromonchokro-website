import type { MetadataRoute } from 'next';
import { getSettings } from '@/lib/repos/content';
import { siteUrl } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export default async function robots(): Promise<MetadataRoute.Robots> {
  const s = await getSettings();
  const base = siteUrl(s.seo);
  // Staging switch in SEO settings: block everything until launch.
  if (s.seo?.robots_noindex) return { rules: { userAgent: '*', disallow: '/' } };
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/api/', '/search'] },
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
