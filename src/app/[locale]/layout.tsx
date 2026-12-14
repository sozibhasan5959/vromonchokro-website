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
import { ContactStack } from '@/components/site/ContactStack';
import { IntroLoader } from '@/components/site/IntroLoader';
import { getMenu, getSettings, type Row } from '@/lib/repos/content';
import { getDict } from '@/lib/dictionary';
import { isLocale, pick, type Locale } from '@/lib/i18n';
import { buildMetadata } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export const viewport: Viewport = { themeColor: '#0c3326', width: 'device-width', initialScale: 1 };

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
  const [s, menu] = await Promise.all([getSettings(), getMenu()]);
  const t = getDict(locale, s.ui_text?.[locale]);
  const b = s.business || {};
  const siteLogo = typeof s.appearance?.site_logo === 'string' && /^(\/uploads\/|https:\/\/)/.test(s.appearance.site_logo) ? s.appearance.site_logo : undefined;
  const gaId: string | undefined = s.seo?.google_analytics_id && /^G-[A-Z0-9]+$/.test(s.seo.google_analytics_id) ? s.seo.google_analytics_id : undefined;
  const ann = s.announcement?.enabled ? { text: pick(s.announcement, 'text', locale), url: s.announcement.url } : null;

  return (
    <html lang={locale === 'bn' ? 'bn-BD' : 'en'} suppressHydrationWarning>
      <body className="min-h-dvh antialiased">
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
          labels={{ menu: t.menu, close: t.close, planTrip: t.bookATrip, track: t.myBooking, admin: t.adminPortal, call: t.call, whatsapp: t.whatsapp, language: t.language, languageCode: t.languageCode, skip: t.skip }}
        />
        <main id="main">{children}</main>
        <Footer locale={locale} t={t} menu={menu} business={b} social={s.social || {}} footer={s.footer || {}} logo={siteLogo} />
        <ContactStack
          phone={b.phone_primary || ''}
          whatsapp={b.whatsapp || ''}
          facebook={s.social?.facebook}
          labels={{ call: t.fabHotline, messenger: t.fabMessenger, whatsapp: t.fabWhatsapp, online: t.fabOnline }}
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
