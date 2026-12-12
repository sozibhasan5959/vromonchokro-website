import type { Metadata } from 'next';
import { PropertyListing } from '@/components/site/PropertyPages';
import { ctx } from '@/lib/page';
import { isLocale } from '@/lib/i18n';
import { buildMetadata } from '@/lib/seo';

type Props = { params: Promise<{ locale: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? buildMetadata({ locale, path: '/houseboats', pageKey: 'houseboats' }) : {};
}
export default async function Page({ params }: Props) {
  const { locale, t } = await ctx(params);
  return <PropertyListing type="houseboat" locale={locale} t={t} />;
}
