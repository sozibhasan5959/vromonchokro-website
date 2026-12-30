import type { Metadata } from 'next';
import { PageHero } from '@/components/site/misc';
import { DestinationTile } from '@/components/site/cards';
import { getPageSeo, listDestinations } from '@/lib/repos/content';
import { ctx } from '@/lib/page';
import { isLocale, pick, pageIntro } from '@/lib/i18n';
import { buildMetadata } from '@/lib/seo';

type Props = { params: Promise<{ locale: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? buildMetadata({ locale, path: '/destinations', pageKey: 'destinations' }) : {};
}
export default async function DestinationsPage({ params }: Props) {
  const { locale, t } = await ctx(params);
  const [dom, intl, seo] = await Promise.all([listDestinations({ region: 'domestic' }), listDestinations({ region: 'international' }), getPageSeo('destinations')]);
  const title = pick(seo, 'title', locale) || t.destinations;
  return (
    <>
      <PageHero locale={locale} title={title} image={seo?.og_image} intro={pageIntro(seo, locale)} crumbs={[{ label: t.breadcrumbHome, href: '/' }, { label: title }]} />
      <div className="container-x space-y-16 py-12 md:py-16">
        {[{ label: t.domestic, items: dom }, { label: t.international, items: intl }].map((g) => g.items.length ? (
          <section key={g.label}>
            <h2 className="mb-6 text-2xl font-bold text-forest-950">{g.label}</h2>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">{g.items.map((d) => <DestinationTile key={d.id} d={d} locale={locale} t={t} className="aspect-[3/4]" sizes="(min-width:1024px) 25vw, 50vw" />)}</div>
          </section>
        ) : null)}
      </div>
    </>
  );
}
