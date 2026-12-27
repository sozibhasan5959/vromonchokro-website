import type { Metadata } from 'next';
import { PageHero } from '@/components/site/misc';
import { DreamForm } from '@/components/site/DreamForm';
import { EnquiryForm } from '@/components/site/EnquiryForm';
import { getPageSeo, listDestinations } from '@/lib/repos/content';
import { ctx, firstParam } from '@/lib/page';
import { isLocale, pick } from '@/lib/i18n';
import { buildMetadata } from '@/lib/seo';

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? buildMetadata({ locale, path: '/plan-trip', pageKey: 'plan-trip' }) : {};
}
/** Custom tours go to ERP > Dream tour requests; an air ticket fare request stays an ordinary enquiry. */
export default async function PlanTripPage({ params, searchParams }: Props) {
  const { locale, t, settings } = await ctx(params);
  const sp = await searchParams;
  const seo = await getPageSeo('plan-trip');
  const title = pick(seo, 'title', locale) || t.customTripTitle;
  const date = firstParam(sp.date);
  const clean = (v?: string, n = 120) => (v || '').replace(/[\r\n]+/g, ' ').trim().slice(0, n);
  const q = clean(firstParam(sp.q), 120);
  const air = firstParam(sp.service) === 'air';
  const from = clean(firstParam(sp.from), 80);
  const route = air ? [from, q].filter(Boolean).join(' → ') : q;
  const airMsg = air ? (locale === 'bn' ? `এয়ার টিকেটের দাম জানতে চাই${route ? `: ${route}` : ''}।` : `Air ticket fare request${route ? `: ${route}` : ''}.`) : undefined;
  const day = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined;
  const count = (v?: string) => v?.replace(/\D/g, '').slice(0, 3);
  const adults = count(firstParam(sp.adults) || firstParam(sp.pax));
  const children = count(firstParam(sp.children));
  return (
    <>
      <PageHero locale={locale} title={title} image={seo?.og_image} intro={t.customTripText} crumbs={[{ label: t.breadcrumbHome, href: '/' }, { label: title }]} />
      {air ? (
        <div className="container-x max-w-3xl py-12 md:py-16">
          <div className="rounded-[var(--radius-card)] bg-white p-6 shadow-[var(--shadow-lift)] md:p-10">
            <EnquiryForm idPrefix="plan" locale={locale} t={t} kind="custom" whatsapp={settings.business?.whatsapp} showDestination
              defaults={{ destination: route || undefined, date: day, pax: adults, children, message: airMsg }} />
          </div>
        </div>
      ) : (
        <div className="container-x max-w-5xl py-10 md:py-14">
          <DreamForm locale={locale} whatsapp={settings.business?.whatsapp || ''}
            places={(await listDestinations({})).map((d) => ({ name: pick(d, 'name', locale), image: d.cover_image || null }))}
            defaults={{ place: q || undefined, date: day, adults: Number(adults) || undefined, children: Number(children) || undefined }} />
        </div>
      )}
    </>
  );
}
