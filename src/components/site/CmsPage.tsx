import { notFound } from 'next/navigation';
import { PageHero, Html, JsonLd, breadcrumbLd } from './misc';
import { getPage } from '@/lib/repos/content';
import { isFallback, pick, type Locale } from '@/lib/i18n';
import type { Dict } from '@/lib/dictionary';
import { buildMetadata, excerpt, siteUrl } from '@/lib/seo';
import type { Row } from '@/lib/repos/content';

export async function cmsPageMeta(slug: string, locale: Locale) {
  const p = await getPage(slug);
  if (!p) return {};
  return buildMetadata({ locale, path: `/${slug}`, pageKey: slug, title: pick(p, 'seo_title', locale) || pick(p, 'title', locale), description: pick(p, 'seo_description', locale) || excerpt(pick(p, 'content', locale)) });
}

export async function CmsPage({ slug, locale, t, settings, children }: { slug: string; locale: Locale; t: Dict; settings: Row; children?: React.ReactNode }) {
  const page = await getPage(slug);
  if (!page) notFound();
  const title = pick(page, 'title', locale);
  const crumbs = [{ label: t.breadcrumbHome, href: '/' }, { label: title }];
  return (
    <>
      <PageHero locale={locale} title={title} crumbs={crumbs} />
      <div className="container-x py-12 md:py-16">
        {isFallback(page, 'content', locale) ? <p className="mb-4 text-sm text-ink-500">{t.translationNote}</p> : null}
        <Html html={pick(page, 'content', locale)} />
        {children}
      </div>
      <JsonLd data={breadcrumbLd(siteUrl(settings.seo), locale, crumbs)} />
    </>
  );
}
