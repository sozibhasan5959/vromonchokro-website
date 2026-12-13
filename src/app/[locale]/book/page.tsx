import type { Metadata } from 'next';
import Link from 'next/link';
import { CalendarCheck2, Headphones, ShieldCheck } from 'lucide-react';
import { ctx, firstParam } from '@/lib/page';
import { isLocale, lp } from '@/lib/i18n';
import { buildMetadata } from '@/lib/seo';
import { listBookables } from '@/lib/server/bookings';
import { publicMethods } from '@/lib/server/payments';
import { paySettings } from '@/lib/server/booking-pay';
import { BookingForm } from '@/components/site/BookingForm';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return buildMetadata({ locale, path: '/book', title: locale === 'en' ? 'Book your trip' : 'ট্যুর বুক করুন', description: locale === 'en' ? 'Book a tour package, resort or houseboat with VromonChokro.' : 'ভ্রমণচক্রের সাথে ট্যুর প্যাকেজ, রিসোর্ট বা হাউসবোট বুক করুন।' });
}

export default async function BookPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { locale, t, settings } = await ctx(params);
  const sp = await searchParams;
  const [options, methods] = await Promise.all([listBookables(locale), publicMethods(locale)]);
  const b = settings.business || {};
  const perks = [
    { icon: ShieldCheck, text: t.bookingFormNote },
    { icon: Headphones, text: `${t.needHelp} ${b.phone_primary || ''}` },
  ];
  return (
    <div className="bg-sand-50 py-10 sm:py-14">
      <div className="container-x grid max-w-5xl gap-8 lg:grid-cols-[1fr_22rem]">
        <section className="rounded-2xl border border-sand-200 bg-white p-6 sm:p-8">
          <p className="inline-flex items-center gap-2 rounded-full bg-ember-50 px-3 py-1 text-sm font-semibold text-ember-700"><CalendarCheck2 aria-hidden className="size-4" />{t.bookNow}</p>
          <h1 className="mb-6 mt-3 font-display text-3xl font-bold text-forest-950">{locale === 'en' ? 'Book your trip' : 'আপনার ট্যুর বুক করুন'}</h1>
          <BookingForm locale={locale} t={t} options={options.map((o) => ({ key: o.key, type: o.type, title: o.title, price: o.price, currency: o.currency }))}
            methods={methods} payMode={paySettings(settings.booking).atBooking} advancePercent={paySettings(settings.booking).advancePercent}
            defaults={{ item: firstParam(sp.item), date: firstParam(sp.date), adults: firstParam(sp.pax), promo: firstParam(sp.promo) }} />
        </section>
        <aside className="space-y-4">
          {perks.map((p, i) => <div key={i} className="flex gap-3 rounded-2xl bg-white p-5 text-sm text-ink-700"><p.icon aria-hidden className="size-6 shrink-0 text-forest-700" />{p.text}</div>)}
          <Link href={lp(locale, '/booking/track')} className="block rounded-2xl bg-forest-900 p-5 font-semibold text-white">{t.trackBooking} →</Link>
        </aside>
      </div>
    </div>
  );
}
