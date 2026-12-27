import { Phone, MessageCircle } from 'lucide-react';
import { EnquiryForm } from './EnquiryForm';
import { BookingForm } from './BookingForm';
import { QuestionForm } from './QuestionForm';
import { EnquiryToggle } from './EnquiryToggle';
import { formatMoney, type Locale } from '@/lib/i18n';
import type { Dict } from '@/lib/dictionary';
import { publicMethods } from '@/lib/server/payments';
import { paySettings } from '@/lib/server/booking-pay';
import { getSettings } from '@/lib/repos/content';

type Props = {
  locale: Locale; t: Dict; price?: unknown; currency?: string; priceNote?: string; priceLabel?: string;
  itemType: 'tour' | 'event' | 'visa' | 'resort' | 'houseboat'; itemSlug: string; itemTitle: string;
  phone: string; whatsapp: string; kind?: 'booking' | 'visa' | 'property'; closed?: string | null; showTravelDetails?: boolean;
};

/**
 * Sticky price + booking panel on detail pages: "Book now" form on top, "Booking enquiry" below it.
 * Visa services without a fee keep the enquiry form only. On mobile it renders inline below the content, with a fixed action bar.
 */
export async function BookingAside({ locale, t, price, currency = 'BDT', priceNote, priceLabel, itemType, itemSlug, itemTitle, phone, whatsapp, kind = 'booking', closed, showTravelDetails = true }: Props) {
  const money = formatMoney(price as number, currency, locale);
  const wa = `https://wa.me/${whatsapp}?text=${encodeURIComponent(itemTitle)}`;
  const n = Number(price);
  // A visa service with a fee is booked and paid like everything else; without one it stays an enquiry.
  const bookable = itemType !== 'visa' || n > 0;
  const methods = bookable && !closed ? await publicMethods(locale) : [];
  const ps = paySettings((await getSettings()).booking);
  const enquiry = <EnquiryForm locale={locale} t={t} kind={kind} itemType={itemType} itemSlug={itemSlug} itemTitle={itemTitle} whatsapp={whatsapp} showTravelDetails={showTravelDetails} />;
  return (
    <>
      <div id="enquire" className="rounded-2xl border border-sand-200 bg-white p-6 shadow-[0_10px_30px_-18px_rgba(18,21,48,0.35)] lg:sticky lg:top-28">
        {money ? (
          <div className="border-b border-sand-200 pb-5">
            <p className="text-sm text-ink-500">{priceLabel || t.startsFrom}</p>
            <p className="font-display text-[2.1rem] font-bold leading-tight text-ember-600">{money}</p>
            {priceNote ? <p className="text-sm text-ink-500">{priceNote}</p> : null}
          </div>
        ) : null}
        <div className="pt-5">
          {closed ? (
            <p className="rounded-md bg-sand-100 p-4 text-ink-700">{closed}</p>
          ) : bookable ? (
            <>
              <h2 className="mb-4 text-xl font-bold text-forest-950">{t.bookNow}</h2>
              <BookingForm locale={locale} t={t} methods={methods} payMode={ps.atBooking} advancePercent={ps.advancePercent}
                fixed={{ key: `${itemType}:${itemSlug}`, type: itemType, title: itemTitle, price: Number.isFinite(n) && n > 0 ? n : null, currency }} />
              <QuestionForm locale={locale} t={t} itemType={itemType} itemSlug={itemSlug} itemTitle={itemTitle} whatsapp={whatsapp} />
              <EnquiryToggle label={t.bookingEnquiry} title={t.haveQuestion} text={t.haveQuestionText}>{enquiry}</EnquiryToggle>
            </>
          ) : (
            <>
              <h2 className="mb-4 text-xl font-bold text-forest-950">{t.bookNow}</h2>
              {enquiry}
              <QuestionForm locale={locale} t={t} itemType={itemType} itemSlug={itemSlug} itemTitle={itemTitle} whatsapp={whatsapp} />
            </>
          )}
          <div className="mt-5 grid grid-cols-2 gap-2">
            <a href={`tel:${phone}`} className="flex items-center justify-center gap-2 rounded-md border border-sand-300 py-2.5 text-sm font-semibold text-forest-900 hover:border-forest-700"><Phone aria-hidden className="size-4" />{t.call}</a>
            <a href={wa} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 rounded-md border border-sand-300 py-2.5 text-sm font-semibold text-forest-900 hover:border-forest-700"><MessageCircle aria-hidden className="size-4" />{t.whatsapp}</a>
          </div>
        </div>
      </div>
      {/* Mobile action bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 flex items-center gap-3 border-t border-sand-200 bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
        {money ? (
          <p className="min-w-0 flex-1 leading-tight"><span className="block text-xs text-ink-500">{priceLabel || t.startsFrom}</span><span className="font-display text-lg font-bold text-ember-600">{money}</span></p>
        ) : <span className="flex-1" />}
        <a href={`tel:${phone}`} className="grid size-11 place-items-center rounded-md border border-sand-300 text-forest-900"><Phone aria-hidden className="size-5" /><span className="sr-only">{t.call}</span></a>
        <a href="#enquire" className="rounded-md bg-ember-600 px-5 py-3 font-semibold text-white">{t.bookNow}</a>
      </div>
    </>
  );
}
