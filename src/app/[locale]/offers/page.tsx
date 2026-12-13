import type { Metadata } from 'next';
import { BadgePercent, MessageCircle } from 'lucide-react';
import { PageHero } from '@/components/site/misc';
import { OfferCampaign, OfferCard } from '@/components/site/Offers';
import { getPageSeo, listOffers } from '@/lib/repos/content';
import { ctx } from '@/lib/page';
import { isLocale, pick } from '@/lib/i18n';
import { buildMetadata } from '@/lib/seo';
import { dhakaToday } from '@/lib/dates';

type Props = { params: Promise<{ locale: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? buildMetadata({ locale, path: '/offers', pageKey: 'offers', fallback: { title: locale === 'bn' ? 'অফার ও ডিসকাউন্ট' : 'Offers & deals', description: locale === 'bn' ? 'ভ্রমণচক্রের চলতি ট্যুর অফার, প্রোমো কোড ও সীমিত সময়ের ডিসকাউন্ট।' : 'Current VromonChokro tour offers, promo codes and limited-time discounts.' } }) : {};
}

export default async function OffersPage({ params }: Props) {
  const { locale, t, settings } = await ctx(params);
  const today = dhakaToday();
  const [offers, seo] = await Promise.all([listOffers(today), getPageSeo('offers')]);
  const campaigns = offers.filter((o) => o.is_featured);
  const rest = offers.filter((o) => !o.is_featured);
  const title = pick(seo, 'title', locale) || t.offersTitle;
  const wa = settings.business?.whatsapp;
  return (
    <>
      <PageHero locale={locale} title={title} intro={pick(seo, 'description', locale) || t.offersIntro} image={seo?.og_image} crumbs={[{ label: t.breadcrumbHome, href: '/' }, { label: title }]} />
      <div className="container-x space-y-10 py-12 md:py-16">
        {campaigns.map((o) => <OfferCampaign key={o.id} o={o} locale={locale} t={t} today={today} />)}
        {rest.length ? (
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {rest.map((o) => <li key={o.id} className="flex"><OfferCard o={o} locale={locale} t={t} today={today} /></li>)}
          </ul>
        ) : null}
        {!offers.length ? (
          <div className="mx-auto max-w-xl rounded-3xl border border-sand-200 bg-white p-10 text-center">
            <BadgePercent aria-hidden className="mx-auto size-12 text-sand-300" />
            <h2 className="mt-4 font-display text-2xl font-bold text-forest-950">{t.noOffersTitle}</h2>
            <p className="mt-2 text-ink-500">{t.noOffersText}</p>
            {wa ? <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className="mt-6 inline-flex items-center gap-2 rounded-md bg-[#1fa855] px-5 py-3 font-semibold text-white"><MessageCircle aria-hidden className="size-4" />{t.askOnWhatsapp}</a> : null}
          </div>
        ) : null}
      </div>
    </>
  );
}
