import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHero, Html, JsonLd, breadcrumbLd } from '@/components/site/misc';
import { TourCard } from '@/components/site/cards';
import { EnquiryForm } from '@/components/site/EnquiryForm';
import { getDestination, listTours } from '@/lib/repos/content';
import { ctx } from '@/lib/page';
import { isLocale, lp, pick } from '@/lib/i18n';
import { buildMetadata, siteUrl } from '@/lib/seo';

type Props = { params: Promise<{ locale: string; slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const d = await getDestination(decodeURIComponent(slug));
  if (!d) return {};
  return buildMetadata({ locale, path: `/destinations/${d.slug}`, title: pick(d, 'seo_title', locale) || pick(d, 'name', locale), description: pick(d, 'seo_description', locale) || pick(d, 'summary', locale), image: d.og_image || d.cover_image });
}
export default async function DestinationPage({ params }: Props) {
  const { locale, t, settings } = await ctx(params);
  const { slug } = await params;
  const d = await getDestination(decodeURIComponent(slug));
  if (!d) notFound();
  const name = pick(d, 'name', locale);
  const tours = await listTours({ destination: d.id });
  const crumbs = [{ label: t.breadcrumbHome, href: '/' }, { label: t.destinations, href: '/destinations' }, { label: name }];
  return (
    <>
      <PageHero locale={locale} title={name} intro={pick(d, 'summary', locale)} image={d.cover_image} crumbs={crumbs} />
      <div className="container-x space-y-14 py-12 md:py-16">
        <Html html={pick(d, 'description', locale)} />
        <section>
          <h2 className="mb-6 text-2xl font-bold text-forest-950">{t.packagesHere}</h2>
          {tours.length ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{tours.map((tour) => <TourCard key={tour.id} tour={tour} locale={locale} t={t} />)}</div>
          ) : (
            <div className="grid gap-8 rounded-[var(--radius-card)] bg-forest-50 p-6 md:grid-cols-2 md:p-10">
              <div><h3 className="text-xl font-bold text-forest-950">{t.customTripTitle}</h3><p className="mt-2 text-ink-700">{t.customTripText}</p><Link href={lp(locale, '/visa')} className="mt-4 inline-block font-semibold text-forest-800 underline underline-offset-4">{t.visa}</Link></div>
              <EnquiryForm idPrefix="dest" locale={locale} t={t} kind="custom" itemType="destination" itemSlug={d.slug} itemTitle={name} whatsapp={settings.business?.whatsapp} />
            </div>
          )}
        </section>
      </div>
      <JsonLd data={breadcrumbLd(siteUrl(settings.seo), locale, crumbs)} />
    </>
  );
}
