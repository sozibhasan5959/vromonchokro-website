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
  const clean = (v?: string, n = 120) => (v || '').replace(/[\r\n]+/g, ' ').trim().slice(0, n);
  const q = clean(firstParam(sp.q), 160);
  const air = firstParam(sp.service) === 'air';
  const from = clean(firstParam(sp.from), 80);
  const route = air ? [from, q].filter(Boolean).join(' → ') : q;
  const airMsg = air ? (locale === 'bn' ? `এয়ার টিকেটের দাম জানতে চাই${route ? `: ${route}` : ''}।` : `Air ticket fare request${route ? `: ${route}` : ''}.`) : undefined;
  return (
    <>
      <PageHero locale={locale} title={title} image={seo?.og_image} intro={t.customTripText} crumbs={[{ label: t.breadcrumbHome, href: '/' }, { label: title }]} />
      <div className="container-x max-w-3xl py-12 md:py-16">
        <div className="rounded-[var(--radius-card)] bg-white p-6 shadow-[var(--shadow-lift)] md:p-10">
          <EnquiryForm idPrefix="plan" locale={locale} t={t} kind="custom" whatsapp={settings.business?.whatsapp} showDestination
            defaults={{ destination: route || undefined, date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined, pax: (firstParam(sp.adults) || firstParam(sp.pax))?.replace(/\D/g, '').slice(0, 3), children: firstParam(sp.children)?.replace(/\D/g, '').slice(0, 3), message: airMsg }} />
        </div>
      </div>
    </>
  );
}
