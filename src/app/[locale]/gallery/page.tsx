import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Camera, Images, PlayCircle } from 'lucide-react';
import { PageHero } from '@/components/site/misc';
import { Img } from '@/components/site/Img';
import { LightboxScope } from '@/components/site/Lightbox';
import { ReelTile } from '@/components/site/VideoPlayer';
import { getPageSeo, listGallery } from '@/lib/repos/content';
import { ctx } from '@/lib/page';
import { isLocale, lp, pick } from '@/lib/i18n';
import { buildMetadata } from '@/lib/seo';
import { parseVideo } from '@/lib/video';
import { cn } from '@/lib/cn';

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ album?: string }> };
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? buildMetadata({ locale, path: '/gallery', pageKey: 'gallery', fallback: { title: locale === 'bn' ? 'ছবি ও ভিডিও গ্যালারি' : 'Photo & video gallery', description: locale === 'bn' ? 'আমাদের ট্যুর, হাউজবোট আর অতিথিদের ভ্রমণের ছবি ও ভিডিও।' : 'Photos and videos from our tours, houseboats and guests.' } }) : {};
}

const albumLabel = (a: string) => a.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

export default async function GalleryPage({ params, searchParams }: Props) {
  const { locale, t } = await ctx(params);
  const sp = await searchParams;
  const [photos, reels, seo] = await Promise.all([listGallery('photo'), listGallery('reel'), getPageSeo('gallery')]);
  const all = [...reels, ...photos];
  const albums = [...new Set(all.map((g) => String(g.album || 'general')))];
  const album = sp.album && albums.includes(sp.album) ? sp.album : '';
  const inAlbum = (g: { album?: unknown }) => !album || g.album === album;
  // Anything with a playable link goes in the video rail; the rest are photos.
  const videos = all.filter(inAlbum).map((g) => ({ g, v: parseVideo(g.video_url) })).filter((x) => x.v);
  const pics = all.filter(inAlbum).filter((g) => !parseVideo(g.video_url));
  const title = pick(seo, 'title', locale) || t.galleryTitle;

  return (
    <>
      <PageHero locale={locale} title={title} intro={pick(seo, 'description', locale) || t.galleryIntro} image={seo?.og_image} crumbs={[{ label: t.breadcrumbHome, href: '/' }, { label: title }]} />
      <div className="container-x py-12 md:py-16">
        {albums.length > 1 ? (
          <nav aria-label="Albums" className="mb-10 flex flex-wrap justify-center gap-2">
            {['', ...albums].map((a) => (
              <Link key={a || 'all'} prefetch={false} href={lp(locale, a ? `/gallery?album=${encodeURIComponent(a)}` : '/gallery')} aria-current={album === a ? 'true' : undefined}
                className={cn('rounded-full border px-4 py-1.5 text-sm font-semibold transition', album === a ? 'border-forest-800 bg-forest-800 text-white' : 'border-sand-200 bg-white text-ink-700 hover:border-forest-700')}>
                {a ? albumLabel(a) : t.allAlbums}
              </Link>
            ))}
          </nav>
        ) : null}

        {!videos.length && !pics.length ? (
          <div className="rounded-3xl border border-dashed border-sand-300 p-12 text-center text-ink-500"><Images aria-hidden className="mx-auto mb-3 size-10 text-sand-300" />{t.noGallery}</div>
        ) : null}

        <LightboxScope>
          {videos.length ? (
            <section className="mb-14" data-testid="gallery-videos">
              <h2 className="mb-5 flex items-center gap-2 font-display text-2xl font-bold text-forest-950"><PlayCircle aria-hidden className="size-6 text-ember-600" />{t.galleryVideos}</h2>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {videos.map(({ g, v }) => (
                  <li key={g.id}><ReelTile video={v!} poster={g.image} title={pick(g, 'title', locale)} closeLabel={t.close} openLabel={t.openOn} /></li>
                ))}
              </ul>
            </section>
          ) : null}

          {pics.length ? (
            <section data-testid="gallery-photos">
              {videos.length ? <h2 className="mb-5 flex items-center gap-2 font-display text-2xl font-bold text-forest-950"><Camera aria-hidden className="size-6 text-ember-600" />{t.galleryPhotos}</h2> : null}
              <ul className="grid grid-flow-dense grid-cols-2 gap-3 md:grid-cols-4">
                {pics.map((g, i) => {
                  const big = i % 7 === 0;
                  const alt = pick(g, 'title', locale) || title;
                  return (
                    <li key={g.id} className={cn(big && 'col-span-2 row-span-2')}>
                      <button type="button" data-zoom={g.image} data-zoom-alt={alt} aria-label={alt} className="group relative block size-full cursor-zoom-in overflow-hidden rounded-xl">
                        <Img src={g.image} alt={alt} sizes={big ? '(min-width:768px) 50vw, 100vw' : '(min-width:768px) 25vw, 50vw'} className="aspect-square size-full" imgClassName="transition-transform duration-700 group-hover:scale-105" />
                        {pick(g, 'title', locale) ? <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent px-3 pb-2 pt-8 text-left text-sm font-medium text-white opacity-0 transition group-hover:opacity-100">{pick(g, 'title', locale)}</span> : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}
        </LightboxScope>

        <div className="mt-14 flex flex-col items-center gap-4 rounded-3xl bg-forest-950 px-6 py-10 text-center text-white md:flex-row md:justify-between md:px-12 md:text-left">
          <div>
            <h2 className="font-display text-2xl font-bold">{t.memoriesTitle}</h2>
            <p className="mt-1 text-white/70">{t.memoriesIntro}</p>
          </div>
          <Link prefetch={false} href={lp(locale, '/memories')} className="inline-flex shrink-0 items-center gap-2 rounded-md bg-ember-600 px-5 py-3 font-semibold text-white hover:bg-ember-700">{t.seeGuestMemories}<ArrowRight aria-hidden className="size-4" /></Link>
        </div>
      </div>
    </>
  );
}
