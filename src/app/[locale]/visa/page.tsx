import type { Metadata } from 'next';
import { PageHero } from '@/components/site/misc';
import { VisaRow } from '@/components/site/cards';
import { getPageSeo, listVisas } from '@/lib/repos/content';
import { ctx } from '@/lib/page';
import { isLocale, pick, pageIntro } from '@/lib/i18n';
import { buildMetadata } from '@/lib/seo';

type Props = { params: Promise<{ locale: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? buildMetadata({ locale, path: '/visa', pageKey: 'visa' }) : {};
}

export default async function VisaPage({ params }: Props) {
  const { locale, t, settings } = await ctx(params);
  const [visas, seo] = await Promise.all([listVisas(), getPageSeo('visa')]);
  const title = pick(seo, 'title', locale) || t.visa;
  const b = settings.business || {};
  return (
    <>
      <PageHero locale={locale} title={title} image={seo?.og_image} intro={pageIntro(seo, locale)} crumbs={[{ label: t.breadcrumbHome, href: '/' }, { label: title }]} />
      <div className="container-x grid gap-12 py-12 md:py-16 lg:grid-cols-[1fr_20rem]">
        <ul className="grid gap-x-10 md:grid-cols-2">{visas.map((v) => <VisaRow key={v.id} v={v} locale={locale} t={t} reveal />)}</ul>
        <aside className="h-fit rounded-[var(--radius-card)] bg-forest-50 p-6">
          <h2 className="text-lg font-bold text-forest-950">{t.address}</h2>
          <p className="mt-2 text-ink-700">{pick(b, 'address', locale)}</p>
          <p className="mt-4 font-semibold text-forest-900"><a href={`tel:${b.phone_primary}`}>{b.phone_primary}</a></p>
          <p className="text-ink-500">{pick(b, 'hours', locale)}</p>
        </aside>
      </div>
    </>
  );
}
