import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, BadgeCheck, CalendarCheck2, CalendarSync, Phone, ShieldCheck, UsersRound } from 'lucide-react';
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
  const phone = String(b.phone_primary || '');
  const wa = String(b.whatsapp || '').replace(/\D/g, '');
  const why = [
    { icon: ShieldCheck, text: t.bookWhy1 },
    { icon: UsersRound, text: t.bookWhy2 },
    { icon: CalendarSync, text: t.bookWhy3 },
  ];
  return (
    <div className="bg-sand-50 pb-14">
      <div className="relative overflow-hidden bg-forest-900 pb-28 pt-10 text-white sm:pt-14">
        <div aria-hidden className="absolute inset-0 bg-[radial-gradient(70%_120%_at_100%_0%,rgba(255,255,255,.09),transparent_60%),radial-gradient(50%_90%_at_0%_100%,rgba(215,20,26,.22),transparent_70%)]" />
        <div className="container-x relative max-w-5xl">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm font-semibold text-white ring-1 ring-white/20"><CalendarCheck2 aria-hidden className="size-4" />{t.bookNow}</p>
          <h1 className="mt-3 font-display text-3xl font-bold sm:text-4xl">{t.bookPageTitle}</h1>
        </div>
      </div>
      <div className="container-x relative -mt-20 grid max-w-5xl items-start gap-6 lg:grid-cols-[1fr_20rem]">
        <section className="rounded-3xl bg-white p-6 shadow-[0_20px_50px_-24px_rgba(18,21,48,.35)] ring-1 ring-black/5 sm:p-8">
          <BookingForm locale={locale} t={t} options={options.map((o) => ({ key: o.key, type: o.type, title: o.title, price: o.price, currency: o.currency }))}
            methods={methods} payMode={paySettings(settings.booking).atBooking} advancePercent={paySettings(settings.booking).advancePercent}
            defaults={{ item: firstParam(sp.item), date: firstParam(sp.date), adults: firstParam(sp.pax), promo: firstParam(sp.promo) }} />
        </section>
        <aside className="rounded-3xl bg-white p-6 ring-1 ring-black/5 lg:sticky lg:top-28">
          <h2 className="flex items-center gap-2 font-semibold text-forest-900"><BadgeCheck aria-hidden className="size-5 text-forest-700" />{t.bookWhyTitle}</h2>
          <ul className="mt-4 space-y-3">
            {why.map((w, i) => <li key={i} className="flex gap-3 text-sm text-ink-700"><w.icon aria-hidden className="mt-0.5 size-4 shrink-0 text-forest-600" />{w.text}</li>)}
          </ul>
          <div className="mt-6 border-t border-sand-200 pt-5">
            <p className="text-sm font-semibold text-ink-900">{t.needHelp}</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {phone ? <a href={`tel:${phone}`} className="flex items-center justify-center gap-1.5 rounded-xl bg-forest-50 py-2.5 text-sm font-semibold text-forest-800 hover:bg-forest-100"><Phone aria-hidden className="size-4" />{t.call}</a> : null}
              {wa ? <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-1.5 rounded-xl bg-[#e7f8ee] py-2.5 text-sm font-semibold text-[#126b3a] hover:bg-[#d6f2e2]">{t.whatsapp}</a> : null}
            </div>
          </div>
          <Link href={lp(locale, '/booking/track')} className="group mt-4 flex items-center justify-between rounded-xl px-1 py-2 text-sm font-semibold text-forest-800 hover:text-forest-950">{t.trackBooking}<ArrowRight aria-hidden className="size-4 transition group-hover:translate-x-0.5" /></Link>
        </aside>
      </div>
    </div>
  );
}
