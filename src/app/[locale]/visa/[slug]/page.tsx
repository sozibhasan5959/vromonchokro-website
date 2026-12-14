import type { Metadata } from 'next';
import { parseDocItems } from '@/lib/server/documents';
import { notFound } from 'next/navigation';
import { Clock, Globe2, Wallet } from 'lucide-react';
import { Html, JsonLd, breadcrumbLd } from '@/components/site/misc';
import { PackageView, PvSection } from '@/components/site/PackageView';
import { BookingAside } from '@/components/site/BookingAside';
import { VisaRow } from '@/components/site/cards';
import { getVisa, listVisas } from '@/lib/repos/content';
import { ctx } from '@/lib/page';
import { formatMoney, isFallback, isLocale, pick } from '@/lib/i18n';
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
  const docList = parseDocItems(v.doc_items);
  const country = pick(v, 'country', locale);
  const fee = formatMoney(v.fee as number, v.currency, locale);
  return (
    <>
      <PackageView
        locale={locale} crumbs={crumbs} eyebrow={t.visa} title={title} summary={pick(v, 'summary', locale)}
        images={v.cover_image ? [v.cover_image] : []} viewAllLabel={t.viewPhotos}
        facts={[
          { icon: <Globe2 />, label: t.country, value: country },
          { icon: <Clock />, label: t.processingTime, value: pick(v, 'processing_time', locale) },
          ...(fee ? [{ icon: <Wallet />, label: t.visaFee, value: fee }] : []),
        ].filter((f) => f.value)}
        aside={<BookingAside locale={locale} t={t} price={v.fee} currency={v.currency} priceLabel={t.visaFee} priceNote={pick(v, 'fee_note', locale)} itemType="visa" itemSlug={v.slug} itemTitle={title} phone={b.phone_primary} whatsapp={b.whatsapp} kind="visa" showTravelDetails={false} />}
      >
        {req ? (
          <PvSection title={t.requiredDocs}>
            {isFallback(v, 'requirements', locale) ? <p className="mb-4 text-sm text-ink-500">{t.translationNote}</p> : null}
            <Html html={req} />
          </PvSection>
        ) : null}
        {docList.length ? (
          <PvSection title={t.docsBeforeBooking}>
            <ul className="space-y-2" data-testid="visa-doc-list">
              {docList.map((d) => (
                <li key={d.key} className="flex gap-2"><span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-forest-700" /><span><b className="font-semibold text-ink-900">{locale === 'en' ? d.label_en : d.label_bn}</b>{d.required ? '' : ` (${t.docOptional})`}{(locale === 'en' ? d.note_en : d.note_bn) ? <span className="text-ink-500"> · {locale === 'en' ? d.note_en : d.note_bn}</span> : null}</span></li>
              ))}
            </ul>
          </PvSection>
        ) : null}
        {pick(v, 'content', locale) ? <PvSection><Html html={pick(v, 'content', locale)} /></PvSection> : null}
        {others.length ? (
          <PvSection title={t.related}>
            <ul className="grid gap-x-8 md:grid-cols-2">{others.map((o) => <VisaRow key={o.id} v={o} locale={locale} t={t} />)}</ul>
          </PvSection>
        ) : null}
      </PackageView>
      <JsonLd data={breadcrumbLd(siteUrl(settings.seo), locale, crumbs)} />
    </>
  );
}
