import type { Metadata } from 'next';
import { PageHero } from '@/components/site/misc';
import { DreamForm } from '@/components/site/DreamForm';
import { EnquiryForm } from '@/components/site/EnquiryForm';
import { getPageSeo, listDestinations } from '@/lib/repos/content';
import { ctx, firstParam } from '@/lib/page';
import { isLocale, pick } from '@/lib/i18n';
import { buildMetadata } from '@/lib/seo';
import { dmy } from '@/lib/dates';
import { partText } from '@/lib/site-parts';
import { tripBusiness } from '@/lib/server/dream';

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
  const endRaw = firstParam(sp.end);
  const day = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined;
  const end = day && endRaw && /^\d{4}-\d{2}-\d{2}$/.test(endRaw) && endRaw >= day ? endRaw : undefined;
  const when = locale === 'bn' ? [day && ` ফ্লাইট ${dmy(day)}।`, end && ` ফেরা ${dmy(end)}।`] : [day && ` Flying ${dmy(day)}.`, end && ` Returning ${dmy(end)}.`];
  const airMsg = air ? (locale === 'bn' ? `এয়ার টিকেটের দাম জানতে চাই${route ? `: ${route}` : ''}।${when.filter(Boolean).join('')}` : `Air ticket fare request${route ? `: ${route}` : ''}.${when.filter(Boolean).join('')}`) : undefined;
  const count = (v?: string) => v?.replace(/\D/g, '').slice(0, 3);
  const adults = count(firstParam(sp.adults) || firstParam(sp.pax));
  const children = count(firstParam(sp.children));
  const infants = count(firstParam(sp.infants));
  const asked = firstParam(sp.region);
  const region = asked === 'international' || asked === 'domestic' ? asked : undefined;
  const [places, biz] = air ? [[], null] : await Promise.all([listDestinations({}), tripBusiness(locale)]);
  return (
    <>
      <PageHero locale={locale} title={title} image={seo?.og_image} intro={t.customTripText} crumbs={[{ label: t.breadcrumbHome, href: '/' }, { label: title }]} />
      {air ? (
        <div className="container-x max-w-3xl py-12 md:py-16">
          <div className="rounded-[var(--radius-card)] bg-white p-6 shadow-[var(--shadow-lift)] md:p-10">
            <EnquiryForm idPrefix="plan" locale={locale} t={t} kind="custom" whatsapp={settings.business?.whatsapp} showDestination showInfants
              defaults={{ destination: route || undefined, date: day, pax: adults, children, infants, message: airMsg }} />
          </div>
        </div>
      ) : (
        <div className="container-x max-w-5xl py-10 md:py-14">
          <DreamForm key={region || 'any'} locale={locale} text={partText('plan', locale, settings.ui_text?.[locale])} choices={partText('choice', locale, settings.ui_text?.[locale])} whatsapp={settings.business?.whatsapp || ''}
            business={biz!}
            places={places.map((d) => ({ name: pick(d, 'name', locale), image: d.cover_image || null, region: d.region === 'international' ? 'international' as const : 'domestic' as const }))}
            defaults={{ region, place: q || undefined, date: day, end, adults: Number(adults) || undefined, children: Number(children) || undefined }} />
        </div>
      )}
    </>
  );
}
