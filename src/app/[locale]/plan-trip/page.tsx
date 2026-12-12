import type { Metadata } from 'next';
import { PageHero } from '@/components/site/misc';
import { EnquiryForm } from '@/components/site/EnquiryForm';
import { getPageSeo } from '@/lib/repos/content';
import { ctx, firstParam } from '@/lib/page';
import { isLocale, pick } from '@/lib/i18n';
import { buildMetadata } from '@/lib/seo';

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? buildMetadata({ locale, path: '/plan-trip', pageKey: 'plan-trip' }) : {};
}
export default async function PlanTripPage({ params, searchParams }: Props) {
  const { locale, t, settings } = await ctx(params);
  const sp = await searchParams;
  const seo = await getPageSeo('plan-trip');
  const title = pick(seo, 'title', locale) || t.customTripTitle;
  const date = firstParam(sp.date);
  return (
    <>
      <PageHero locale={locale} title={title} intro={t.customTripText} crumbs={[{ label: t.breadcrumbHome, href: '/' }, { label: title }]} />
      <div className="container-x max-w-3xl py-12 md:py-16">
        <div className="rounded-[var(--radius-card)] bg-white p-6 shadow-[var(--shadow-lift)] md:p-10">
          <EnquiryForm idPrefix="plan" locale={locale} t={t} kind="custom" whatsapp={settings.business?.whatsapp} showDestination
            defaults={{ destination: firstParam(sp.q)?.slice(0, 160), date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined, pax: firstParam(sp.pax)?.replace(/\D/g, '').slice(0, 3) }} />
        </div>
      </div>
    </>
  );
}
