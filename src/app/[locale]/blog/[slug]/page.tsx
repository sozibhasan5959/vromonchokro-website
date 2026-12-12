import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CalendarDays, UserRound } from 'lucide-react';
import { Breadcrumbs, Html, JsonLd, breadcrumbLd } from '@/components/site/misc';
import { LightboxScope } from '@/components/site/Lightbox';
import { Img } from '@/components/site/Img';
import { PostCard } from '@/components/site/cards';
import { getPost, listPosts } from '@/lib/repos/content';
import { ctx } from '@/lib/page';
import { formatDate, isFallback, isLocale, lp, pick } from '@/lib/i18n';
import { buildMetadata, excerpt, siteUrl, absUrl } from '@/lib/seo';

type Props = { params: Promise<{ locale: string; slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const p = await getPost(decodeURIComponent(slug));
  if (!p) return {};
  return buildMetadata({
    locale, path: `/blog/${p.slug}`, type: 'article',
    title: pick(p, 'seo_title', locale) || pick(p, 'title', locale),
    description: pick(p, 'seo_description', locale) || pick(p, 'excerpt', locale) || excerpt(pick(p, 'content', locale)),
    image: p.og_image || p.cover_image,
  });
}

export default async function PostPage({ params }: Props) {
  const { locale, t, settings } = await ctx(params);
  const { slug } = await params;
  const post = await getPost(decodeURIComponent(slug));
  if (!post) notFound();
  const title = pick(post, 'title', locale);
  const crumbs = [{ label: t.breadcrumbHome, href: '/' }, { label: t.blog, href: '/blog' }, { label: title }];
  const more = await listPosts({ limit: 3, excludeId: post.id });
  const base = siteUrl(settings.seo);
  const content = pick(post, 'content', locale);
  return (
    <article>
      <header className="container-x max-w-4xl pt-10 md:pt-14">
        <Breadcrumbs locale={locale} items={crumbs} tone="light" />
        {pick(post, 'cat', locale) ? <p className="mt-6 font-semibold text-forest-700">{pick(post, 'cat', locale)}</p> : null}
        <h1 className="mt-2 text-[2.2rem] font-bold text-forest-950 md:text-[3rem]">{title}</h1>
        <p className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-ink-500">
          <span className="flex items-center gap-1.5"><CalendarDays aria-hidden className="size-4" /><time dateTime={String(post.date).slice(0, 10)}>{formatDate(post.date, locale)}</time></span>
          {post.author_name ? <span className="flex items-center gap-1.5"><UserRound aria-hidden className="size-4" />{post.author_name}</span> : null}
        </p>
      </header>
      {post.cover_image ? <LightboxScope className="container-x mt-8 max-w-5xl"><button type="button" data-zoom={post.cover_image} data-zoom-alt={title} aria-label={title} className="block w-full cursor-zoom-in"><Img src={post.cover_image} alt={title} sizes="(min-width:1024px) 1000px, 100vw" priority className="aspect-[16/8] rounded-[var(--radius-card)]" /></button></LightboxScope> : null}
      <div className="container-x max-w-3xl py-12">
        {isFallback(post, 'content', locale) ? <p className="mb-4 text-sm text-ink-500">{t.translationNote}</p> : null}
        <Html html={content} className="text-[1.1rem]" />
      </div>
      {more.length ? (
        <section className="bg-sand-100 py-16">
          <div className="container-x">
            <h2 className="mb-8 text-2xl font-bold text-forest-950">{t.related}</h2>
            <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">{more.map((p) => <PostCard key={p.id} post={p} locale={locale} t={t} />)}</div>
          </div>
        </section>
      ) : null}
      <JsonLd data={breadcrumbLd(base, locale, crumbs)} />
      <JsonLd data={{
        '@context': 'https://schema.org', '@type': 'BlogPosting', headline: title, image: absUrl(base, post.cover_image),
        datePublished: `${String(post.date).replace(' ', 'T')}+06:00`, dateModified: `${String(post.updated_at).replace(' ', 'T')}+06:00`,
        author: { '@type': 'Organization', name: post.author_name || pick(settings.business, 'name', locale) },
        publisher: { '@type': 'Organization', name: pick(settings.business, 'name', locale), logo: { '@type': 'ImageObject', url: `${base}/brand/logo-white.png` } },
        mainEntityOfPage: `${base}${lp(locale, `/blog/${post.slug}`)}`, inLanguage: locale === 'bn' ? 'bn-BD' : 'en',
      }} />
    </article>
  );
}
