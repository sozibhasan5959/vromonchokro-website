import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Breadcrumbs, Html, JsonLd, breadcrumbLd } from '@/components/site/misc';
import { LightboxScope } from '@/components/site/Lightbox';
import { Img } from '@/components/site/Img';
import { cmsPageMeta } from '@/components/site/CmsPage';
import { getPage, listGallery } from '@/lib/repos/content';
import { ctx } from '@/lib/page';
import { digits, isLocale, pick } from '@/lib/i18n';
import { siteUrl } from '@/lib/seo';

type Props = { params: Promise<{ locale: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? cmsPageMeta('about', locale) : {};
}

export default async function AboutPage({ params }: Props) {
  const { locale, t, settings } = await ctx(params);
  const [page, photos] = await Promise.all([getPage('about'), listGallery('photo', 4)]);
  if (!page) notFound();
  const title = pick(page, 'title', locale);
  const crumbs = [{ label: t.breadcrumbHome, href: '/' }, { label: title }];
  const stats = settings.stats || [];
  return (
    <>
      <section className="bg-forest-900 text-white">
        <div className="container-x grid gap-10 pb-16 pt-10 md:pt-14 lg:grid-cols-2 lg:items-end">
          <div>
            <Breadcrumbs locale={locale} items={crumbs} />
            <h1 className="mt-4 text-[2.4rem] font-bold md:text-[3.5rem]">{title}</h1>
            <p className="mt-4 max-w-xl text-lg text-white/80">{pick(settings.business, 'tagline', locale)}</p>
          </div>
          <dl className="grid grid-cols-3 gap-4">
            {stats.map((s: { value: string; label_bn: string; label_en: string }) => (
              <div key={s.value} className="flex flex-col-reverse border-l border-white/20 pl-4">
                <dt className="text-sm text-white/70">{pick(s, 'label', locale)}</dt>
                <dd className="font-display text-3xl font-bold md:text-5xl">{digits(s.value, locale)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
      <div className="container-x grid gap-12 py-14 md:py-20 lg:grid-cols-[1.1fr_0.9fr]">
        <Html html={pick(page, 'content', locale)} className="text-[1.1rem]" />
        {photos.length ? (
          <LightboxScope className="grid h-fit grid-cols-2 gap-3">
            {photos.map((p, n) => (
              <button key={p.id} type="button" data-zoom={p.image} data-zoom-alt={pick(p, 'title', locale)} aria-label={pick(p, 'title', locale) || 'Photo'} className={`block cursor-zoom-in ${n === 0 ? 'col-span-2' : ''}`}>
                <Img src={p.image} alt={pick(p, 'title', locale)} sizes="(min-width:1024px) 20vw, 50vw" className={`rounded-md ${n === 0 ? 'aspect-[16/10]' : 'aspect-square'}`} />
              </button>
            ))}
          </LightboxScope>
        ) : null}
      </div>
      <JsonLd data={breadcrumbLd(siteUrl(settings.seo), locale, crumbs)} />
    </>
  );
}
