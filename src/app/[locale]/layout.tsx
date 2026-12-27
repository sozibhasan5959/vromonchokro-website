import '@fontsource/hind-siliguri/400.css';
import '@fontsource/hind-siliguri/500.css';
import '@fontsource/hind-siliguri/600.css';
import '@fontsource/hind-siliguri/700.css';
import '@fontsource-variable/bricolage-grotesque';
import '../globals.css';
import Script from 'next/script';
import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import { Header, type NavItem } from '@/components/site/Header';
import { Footer } from '@/components/site/Footer';
import { SeenBeacon } from '@/components/site/SeenBeacon';
import { ContactStack } from '@/components/site/ContactStack';
import { IntroLoader } from '@/components/site/IntroLoader';
import { OfferPopup } from '@/components/site/OfferPopup';
import { offerHref } from '@/components/site/Offers';
import { dhakaToday } from '@/lib/dates';
import { customizeConfig, themeCss } from '@/lib/theme';
import { getMenu, getPopupOffer, getSettings, popupPicks, type Row } from '@/lib/repos/content';
import { getDict } from '@/lib/dictionary';
import { formatDate, formatMoney, isLocale, lp, pick, type Locale } from '@/lib/i18n';
import { buildMetadata } from '@/lib/seo';
import { unstable_cache } from 'next/cache';
import { assistantAvailable, assistantSettings } from '@/lib/server/assistant';

// Whether to show the AI chat button: cached with the rest of the site content (cleared when the ERP saves).
const aiAvailable = unstable_cache(() => assistantAvailable().catch(() => false), ['ai-available'], { tags: ['content'], revalidate: 300 });

export const dynamic = 'force-dynamic';

export const viewport: Viewport = { themeColor: '#1d2142', width: 'device-width', initialScale: 1 };

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const s = await getSettings();
  const meta = await buildMetadata({ locale, path: '/', pageKey: 'home' });
  return {
    ...meta,
    verification: {
      google: s.seo?.google_site_verification || undefined,
      other: {
        ...(s.seo?.bing_site_verification ? { 'msvalidate.01': s.seo.bing_site_verification } : {}),
        ...(s.seo?.facebook_domain_verification ? { 'facebook-domain-verification': s.seo.facebook_domain_verification } : {}),
      },
    },
    icons: { icon: '/icon.png', apple: '/apple-icon.png' },
  };
}

function toNav(items: Row[] | undefined, locale: Locale): NavItem[] {
  return (items || []).map((m) => ({ id: m.id, label: pick(m, 'label', locale), badge: pick(m, 'badge', locale) || undefined, url: m.url, newTab: !!m.open_new_tab, children: toNav(m.children, locale) }));
}

export default async function SiteLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const [s, menu, popup, aiOn] = await Promise.all([getSettings(), getMenu(), getPopupOffer(dhakaToday()), aiAvailable()]);
  const ai = assistantSettings((s as Row).assistant);
  const t = getDict(locale, s.ui_text?.[locale]);
  const b = s.business || {};
  const siteLogo = typeof s.appearance?.site_logo === 'string' && /^(\/uploads\/|https:\/\/)/.test(s.appearance.site_logo) ? s.appearance.site_logo : undefined;
  const gaId: string | undefined = s.seo?.google_analytics_id && /^G-[A-Z0-9]+$/.test(s.seo.google_analytics_id) ? s.seo.google_analytics_id : undefined;
  const cz = customizeConfig(s.customize);
  const css = themeCss(cz);
  const rawSecs = s.appearance?.popup_seconds;
  const popupSecs = rawSecs != null && rawSecs !== '' && [0, 7, 8, 9, 10].includes(Number(rawSecs)) ? Number(rawSecs) : 8;
  // Welcome popup: offer first, highlighted packages otherwise (Settings > Logo & intro).
  const popupMode = ['offer', 'picks', 'off'].includes(s.appearance?.popup_mode) ? String(s.appearance?.popup_mode) : 'auto';
  const showOffer = popup && (popupMode === 'auto' || popupMode === 'offer');
  const picks = !showOffer && (popupMode === 'auto' || popupMode === 'picks') ? await popupPicks().catch(() => []) : [];
  const popupUntil = popup?.valid_until ? String(popup.valid_until instanceof Date ? popup.valid_until.toISOString() : popup.valid_until).slice(0, 10) : '';
  const ann = s.announcement?.enabled ? { text: pick(s.announcement, 'text', locale), url: s.announcement.url } : null;

  return (
    <html lang={locale === 'bn' ? 'bn-BD' : 'en'} suppressHydrationWarning>
      <body className="min-h-dvh antialiased">
        {css ? <style id="vc-theme" dangerouslySetInnerHTML={{ __html: css }} /> : null}
        <IntroLoader label={pick(b, 'name', locale)} mode={s.appearance?.intro_mode} />
        <Header
          locale={locale}
          items={toNav(menu.header, locale)}
          phone={b.phone_primary || ''}
          whatsapp={b.whatsapp || ''}
          email={b.email || ''}
          brand={pick(b, 'name', locale)}
          logo={siteLogo}
          announcement={ann}
          bookUrl={cz.book_url || '/book'}
          showTrack={cz.show_track}
          labels={{ menu: t.menu, close: t.close, planTrip: (locale === 'bn' ? cz.book_label_bn : cz.book_label_en) || t.bookATrip, track: (locale === 'bn' ? cz.track_label_bn : cz.track_label_en) || t.myBooking, admin: t.adminPortal, call: t.call, whatsapp: t.whatsapp, language: t.language, languageCode: t.languageCode, skip: t.skip }}
        />
        <main id="main">{children}</main>
        <SeenBeacon />
        <Footer locale={locale} t={t} menu={menu} business={b} social={s.social || {}} footer={s.footer || {}} logo={siteLogo} />
        {showOffer && popup ? (
          <OfferPopup
            seconds={popupSecs}
            offer={{
              key: `${popup.id}:${String(popup.updated_at instanceof Date ? popup.updated_at.getTime() : popup.updated_at || '')}`,
              title: pick(popup, 'title', locale),
              subtitle: pick(popup, 'subtitle', locale) || undefined,
              badge: pick(popup, 'badge', locale) || undefined,
              image: popup.image || null,
              code: popup.promo_code || null,
              href: offerHref(popup, locale),
              external: /^https?:/.test(popup.link_url || ''),
              until: popupUntil ? t.popupUntil.replace('{date}', formatDate(popupUntil, locale)) : undefined,
            }}
            labels={{ cta: t.popupCta, later: t.popupLater, close: t.close, copy: t.copy, copied: t.copied, special: t.popupSpecial }}
          />
        ) : picks.length ? (
          <OfferPopup
            seconds={popupSecs ? Math.max(12, popupSecs) : 0}
            picks={{
              key: `picks:${picks.map((x) => `${x.kind}${x.id}`).join(',')}`,
              title: t.popupPicksTitle,
              subtitle: t.popupPicksText,
              items: picks.map((x) => ({
                title: pick(x, x.kind === 'property' ? 'name' : 'title', locale), image: x.cover_image || null,
                meta: [pick(x, 'location', locale), pick(x, 'duration', locale)].filter(Boolean).join(' · ') || undefined,
                price: Number(x.price_from) ? formatMoney(x.price_from, x.currency || 'BDT', locale) : undefined, from: t.stayFrom,
                href: lp(locale, x.kind === 'tour' ? `/tours/${x.slug}` : x.kind === 'event' ? `/events/${x.slug}` : `/${x.type === 'houseboat' ? 'houseboats' : 'resorts'}/${x.slug}`),
              })),
              allHref: lp(locale, '/tours'), allLabel: t.popupPicksAll,
            }}
            labels={{ cta: t.popupCta, later: t.popupLater, close: t.close, copy: t.copy, copied: t.copied, special: t.popupSpecial }}
          />
        ) : null}
        <ContactStack
          phone={b.phone_primary || ''}
          whatsapp={b.whatsapp || ''}
          facebook={s.social?.facebook}
          labels={{ call: t.fabHotline, messenger: t.fabMessenger, whatsapp: t.fabWhatsapp, online: t.fabOnline }}
          assistant={aiOn ? {
            name: ai.name, locale, greeting: locale === 'en' ? ai.greeting_en : ai.greeting_bn,
            suggestions: (locale === 'en' ? ai.suggestions_en : ai.suggestions_bn).split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 4),
            labels: { open: t.aiOpen, subtitle: t.aiSubtitle, placeholder: t.aiPlaceholder, send: t.aiSend, close: t.close, disclaimer: t.aiDisclaimer, typing: t.aiTyping, error: t.aiError, tooMany: t.aiTooMany, restart: t.aiRestart },
          } : null}
        />
        {gaId ? (
          <>
            <Script src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`} strategy="afterInteractive" />
            <Script id="ga" strategy="afterInteractive">{`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${gaId}');`}</Script>
          </>
        ) : null}
      </body>
    </html>
  );
}
