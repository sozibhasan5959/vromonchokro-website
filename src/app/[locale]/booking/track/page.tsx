import type { Metadata } from 'next';
import { ctx } from '@/lib/page';
import { isLocale } from '@/lib/i18n';
import { buildMetadata } from '@/lib/seo';
import { TrackForm } from '@/components/booking/TrackForm';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const m = await buildMetadata({ locale, path: '/booking/track', fallback: { title: locale === 'bn' ? 'আপনার বুকিং খুঁজুন' : 'Find your booking' } });
  return { ...m, robots: { index: false, follow: true } };
}

export default async function TrackPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t } = await ctx(params);
  return (
    <div className="bg-sand-50 py-12 sm:py-16">
      <div className="container-x max-w-lg">
        <div className="rounded-2xl border border-sand-200 bg-white p-6 sm:p-8">
          <h1 className="font-display text-3xl font-bold text-forest-950">{t.trackTitle}</h1>
          <p className="mb-6 mt-2 text-ink-700">{t.trackText}</p>
          <TrackForm t={t} locale={locale} />
        </div>
      </div>
    </div>
  );
}
