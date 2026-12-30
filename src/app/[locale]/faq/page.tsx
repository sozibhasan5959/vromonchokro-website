import type { Metadata } from 'next';
import { PageHero, FaqList, JsonLd } from '@/components/site/misc';
import { getPageSeo, listFaqs } from '@/lib/repos/content';
import { ctx } from '@/lib/page';
import { isLocale, pick, pageIntro } from '@/lib/i18n';
import { buildMetadata } from '@/lib/seo';

type Props = { params: Promise<{ locale: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? buildMetadata({ locale, path: '/faq', pageKey: 'faq' }) : {};
}
export default async function FaqPage({ params }: Props) {
  const { locale, t } = await ctx(params);
  const [faqs, seo] = await Promise.all([listFaqs(), getPageSeo('faq')]);
  const items = faqs.map((f) => ({ q: pick(f, 'question', locale), a: pick(f, 'answer', locale) }));
  const title = pick(seo, 'title', locale) || t.faq;
  return (
    <>
      <PageHero locale={locale} title={title} image={seo?.og_image} intro={pageIntro(seo, locale)} crumbs={[{ label: t.breadcrumbHome, href: '/' }, { label: title }]} />
      <div className="container-x max-w-4xl py-12 md:py-16"><FaqList items={items} /></div>
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: items.map((i) => ({ '@type': 'Question', name: i.q, acceptedAnswer: { '@type': 'Answer', text: i.a } })) }} />
    </>
  );
}
