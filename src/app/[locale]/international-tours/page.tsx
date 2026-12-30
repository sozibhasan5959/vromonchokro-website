import type { Metadata } from 'next';
import { ToursListing } from '@/components/site/ToursListing';
import { ctx, firstParam } from '@/lib/page';
import { buildMetadata } from '@/lib/seo';
import { getPageSeo } from '@/lib/repos/content';
import { isLocale, pick, pageIntro } from '@/lib/i18n';

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? buildMetadata({ locale, path: '/international-tours', pageKey: 'international-tours' }) : {};
}

export default async function Page({ params, searchParams }: Props) {
  const { locale, t } = await ctx(params);
  const sp = await searchParams;
  const seo = await getPageSeo('international-tours');
  return <ToursListing locale={locale} t={t} category={'international'} sort={firstParam(sp.sort)} title={pick(seo, 'title', locale) || t.tours} intro={pageIntro(seo, locale)} image={seo?.og_image} basePath="/international-tours" />;
}
