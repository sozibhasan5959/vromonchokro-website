import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHero } from '@/components/site/misc';
import { PostCard } from '@/components/site/cards';
import { getPageSeo, listBlogCategories, listPosts } from '@/lib/repos/content';
import { ctx, firstParam } from '@/lib/page';
import { isLocale, lp, pick, pageIntro } from '@/lib/i18n';
import { buildMetadata } from '@/lib/seo';
import { cn } from '@/lib/cn';

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? buildMetadata({ locale, path: '/blog', pageKey: 'blog' }) : {};
}

export default async function BlogPage({ params, searchParams }: Props) {
  const { locale, t } = await ctx(params);
  const cats = await listBlogCategories();
  const raw = firstParam((await searchParams).category);
  const category = cats.find((c) => c.slug === raw)?.slug;
  const [posts, seo] = await Promise.all([listPosts({ category }), getPageSeo('blog')]);
  const title = pick(seo, 'title', locale) || t.blog;
  return (
    <>
      <PageHero locale={locale} title={title} image={seo?.og_image} intro={pageIntro(seo, locale)} crumbs={[{ label: t.breadcrumbHome, href: '/' }, { label: title }]} />
      <div className="container-x py-10 md:py-14">
        <nav className="scroll-rail auto-cols-max gap-2" aria-label={t.blog}>
          {[{ slug: undefined, name_bn: t.filterAll, name_en: t.filterAll }, ...cats].map((c) => (
            <Link key={c.slug || 'all'} href={`${lp(locale, '/blog')}${c.slug ? `?category=${c.slug}` : ''}`} aria-current={category === c.slug ? 'page' : undefined}
              className={cn('rounded-full border px-4 py-2 text-sm font-semibold', category === c.slug ? 'border-forest-800 bg-forest-800 text-white' : 'border-sand-300 text-ink-700 hover:border-forest-700')}>{pick(c, 'name', locale)}</Link>
          ))}
        </nav>
        {posts.length ? (
          <div className="mt-10 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {posts.map((p, n) => <div key={p.id} className={n === 0 ? 'sm:col-span-2' : ''}><PostCard post={p} locale={locale} t={t} large={n === 0} /></div>)}
          </div>
        ) : <p className="mt-10 text-ink-500">{t.noResults}</p>}
      </div>
    </>
  );
}
