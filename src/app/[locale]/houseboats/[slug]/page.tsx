import type { Metadata } from 'next';
import { PropertyDetail, propertyMeta } from '@/components/site/PropertyPages';
import { ctx } from '@/lib/page';
import { isLocale } from '@/lib/i18n';

type Props = { params: Promise<{ locale: string; slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  return isLocale(locale) ? propertyMeta('houseboat', decodeURIComponent(slug), locale) : {};
}
export default async function Page({ params }: Props) {
  const { locale, t, settings } = await ctx(params);
  const { slug } = await params;
  return <PropertyDetail type="houseboat" slug={decodeURIComponent(slug)} locale={locale} t={t} settings={settings} />;
}
