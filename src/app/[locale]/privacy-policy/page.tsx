import type { Metadata } from 'next';
import { CmsPage, cmsPageMeta } from '@/components/site/CmsPage';
import { ctx } from '@/lib/page';
import { isLocale } from '@/lib/i18n';

type Props = { params: Promise<{ locale: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? cmsPageMeta('privacy-policy', locale) : {};
}
export default async function Page({ params }: Props) {
  const { locale, t, settings } = await ctx(params);
  return <CmsPage slug="privacy-policy" locale={locale} t={t} settings={settings} />;
}
