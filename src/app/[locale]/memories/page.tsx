import type { Metadata } from 'next';
import { Camera } from 'lucide-react';
import { PageHero } from '@/components/site/misc';
import { MemoryCard } from '@/components/site/Memories';
import { MemoryForm } from '@/components/site/MemoryForm';
import { LightboxScope } from '@/components/site/Lightbox';
import { getPageSeo, listMemories } from '@/lib/repos/content';
import { ctx } from '@/lib/page';
import { isLocale, pick } from '@/lib/i18n';
import { buildMetadata } from '@/lib/seo';

type Props = { params: Promise<{ locale: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? buildMetadata({ locale, path: '/memories', pageKey: 'memories', fallback: { title: locale === 'bn' ? 'অতিথিদের ভ্রমণ স্মৃতি' : 'Guest travel memories', description: locale === 'bn' ? 'ভ্রমণচক্রের সাথে ঘুরে আসা অতিথিদের ছবি, ভিডিও আর অভিজ্ঞতা।' : 'Photos, videos and stories from guests who travelled with VromonChokro.' } }) : {};
}

export default async function MemoriesPage({ params }: Props) {
  const { locale, t, settings } = await ctx(params);
  const [items, seo] = await Promise.all([listMemories(120), getPageSeo('memories')]);
  const m = settings.media || {};
  const open = m.memories_enabled !== false;
  const maxPhotos = Math.min(12, Math.max(1, Number(m.memories_max_photos) || 6));
  const videoMb = Math.min(100, Math.max(0, m.memories_video_mb === undefined || m.memories_video_mb === '' ? 50 : Number(m.memories_video_mb)));
  const title = pick(seo, 'title', locale) || t.memoriesTitle;
  return (
    <>
      <PageHero locale={locale} title={title} intro={pick(seo, 'description', locale) || t.memoriesIntro} image={seo?.og_image} crumbs={[{ label: t.breadcrumbHome, href: '/' }, { label: title }]} />
      <div className="container-x grid gap-12 py-12 md:py-16 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div>
          {items.length ? (
            <LightboxScope>
              <div className="columns-1 gap-5 sm:columns-2 xl:columns-3 [&>*]:mb-5">
                {items.map((x) => <MemoryCard key={x.id} m={x} locale={locale} t={t} />)}
              </div>
            </LightboxScope>
          ) : (
            <div className="rounded-3xl border border-dashed border-sand-300 p-12 text-center text-ink-500"><Camera aria-hidden className="mx-auto mb-3 size-10 text-sand-300" />{t.noMemories}</div>
          )}
        </div>
        {open ? (
          <aside id="share" className="h-fit scroll-mt-28 rounded-3xl border border-sand-200 bg-white p-6 shadow-sm lg:sticky lg:top-28">
            <h2 className="font-display text-2xl font-bold text-forest-950">{t.shareMemory}</h2>
            <p className="mb-5 mt-1 text-sm text-ink-500">{t.shareMemoryText}</p>
            <MemoryForm t={t} maxPhotos={maxPhotos} videoMb={videoMb} />
          </aside>
        ) : null}
      </div>
    </>
  );
}
