import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Clock, FileCheck2 } from 'lucide-react';
import { PageHero, Html, JsonLd, breadcrumbLd } from '@/components/site/misc';
import { BookingAside } from '@/components/site/BookingAside';
import { VisaRow } from '@/components/site/cards';
import { getVisa, listVisas } from '@/lib/repos/content';
import { ctx } from '@/lib/page';
import { isFallback, isLocale, pick } from '@/lib/i18n';
import { buildMetadata, siteUrl } from '@/lib/seo';

type Props = { params: Promise<{ locale: string; slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const v = await getVisa(decodeURIComponent(slug));
  if (!v) return {};
  const title = pick(v, 'seo_title', locale) || pick(v, 'title', locale);
  const desc = pick(v, 'seo_description', locale) || (locale === 'bn'
    ? `${pick(v, 'title', locale)}: প্রয়োজনীয় কাগজপত্র, প্রসেসিং সময় (${pick(v, 'processing_time', locale)}) ও ফি। ঢাকার মতিঝিল অফিস থেকে প্রসেসিং।`
    : `${pick(v, 'title', locale)}: required documents, processing time (${pick(v, 'processing_time', locale)}) and fee. Processed from our Motijheel, Dhaka office.`);
  return buildMetadata({ locale, path: `/visa/${v.slug}`, title, description: desc, image: v.og_image || v.cover_image });
}

export default async function VisaDetail({ params }: Props) {
  const { locale, t, settings } = await ctx(params);
  const { slug } = await params;
  const v = await getVisa(decodeURIComponent(slug));
  if (!v) notFound();
  const b = settings.business || {};
  const title = pick(v, 'title', locale);
  const crumbs = [{ label: t.breadcrumbHome, href: '/' }, { label: t.visa, href: '/visa' }, { label: title }];
  const others = (await listVisas()).filter((o) => o.id !== v.id).slice(0, 4);
  const req = pick(v, 'requirements', locale);
  return (
    <>
      <PageHero locale={locale} title={title} image={v.cover_image} crumbs={crumbs}>
        <p className="mt-6 flex items-center gap-2 text-white/90"><Clock aria-hidden className="size-4" />{t.processingTime}: {pick(v, 'processing_time', locale)}</p>
      </PageHero>
      <div className="container-x grid gap-12 py-12 pb-28 lg:grid-cols-[1fr_24rem] lg:py-16">
        <div className="min-w-0 space-y-10">
          {pick(v, 'summary', locale) ? <p className="text-xl text-ink-700">{pick(v, 'summary', locale)}</p> : null}
          {req ? (
            <section>
              <h2 className="mb-5 flex items-center gap-2 text-2xl font-bold text-forest-950"><FileCheck2 aria-hidden className="size-6 text-forest-700" />{t.requiredDocs}</h2>
              {isFallback(v, 'requirements', locale) ? <p className="mb-4 text-sm text-ink-500">{t.translationNote}</p> : null}
              <Html html={req} />
            </section>
          ) : null}
          <Html html={pick(v, 'content', locale)} />
          {others.length ? (
            <section className="border-t border-sand-200 pt-10">
              <h2 className="mb-2 text-xl font-bold text-forest-950">{t.related}</h2>
              <ul className="grid gap-x-8 md:grid-cols-2">{others.map((o) => <VisaRow key={o.id} v={o} locale={locale} t={t} />)}</ul>
            </section>
          ) : null}
        </div>
        <aside>
          <BookingAside locale={locale} t={t} price={v.fee} currency={v.currency} priceLabel={t.visaFee} priceNote={pick(v, 'fee_note', locale)} itemType="visa" itemSlug={v.slug} itemTitle={title} phone={b.phone_primary} whatsapp={b.whatsapp} kind="visa" showTravelDetails={false} />
        </aside>
      </div>
      <JsonLd data={breadcrumbLd(siteUrl(settings.seo), locale, crumbs)} />
    </>
  );
}
