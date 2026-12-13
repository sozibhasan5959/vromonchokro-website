import type { MetadataRoute } from 'next';
import { getSettings, sitemapEntries } from '@/lib/repos/content';
import { siteUrl } from '@/lib/seo';

export const dynamic = 'force-dynamic';

const STATIC = ['/', '/tours', '/domestic-tours', '/international-tours', '/offbeat-tours', '/events', '/visa', '/resorts', '/houseboats', '/blog', '/destinations', '/about', '/contact', '/faq', '/plan-trip', '/privacy-policy', '/terms', '/book', '/offers', '/memories', '/gallery'];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const s = await getSettings();
  const base = siteUrl(s.seo);
  const { tours, events, visas, props, posts, dests } = await sitemapEntries();
  const entry = (path: string, lastModified?: string): MetadataRoute.Sitemap[number] => ({
    url: base + (path === '/' ? '' : path),
    lastModified: lastModified ? new Date(lastModified.replace(' ', 'T') + '+06:00') : undefined,
    alternates: { languages: { en: base + (path === '/' ? '' : path), 'bn-BD': `${base}/bn${path === '/' ? '' : path}` } },
  });
  return [
    ...STATIC.map((p) => entry(p)),
    ...tours.map((r) => entry(`/tours/${r.slug}`, r.updated_at)),
    ...events.map((r) => entry(`/events/${r.slug}`, r.updated_at)),
    ...visas.map((r) => entry(`/visa/${r.slug}`, r.updated_at)),
    ...props.map((r) => entry(`/${r.type}s/${r.slug}`, r.updated_at)),
    ...posts.map((r) => entry(`/blog/${r.slug}`, r.updated_at)),
    ...dests.map((r) => entry(`/destinations/${r.slug}`, r.updated_at)),
  ];
}
