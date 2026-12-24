import '@fontsource/hind-siliguri/400.css';
import '@fontsource/hind-siliguri/500.css';
import '@fontsource/hind-siliguri/600.css';
import '@fontsource/hind-siliguri/700.css';
import '../globals.css';
import type { Metadata, Viewport } from 'next';
import { ErpAppShell } from '@/components/admin/ErpAppShell';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: { default: 'ERP | VromonChokro', template: '%s | VromonChokro ERP' },
  robots: { index: false, follow: false },
  icons: { icon: '/icon.png', apple: '/apple-icon.png' },
  // Installable app: Add to Home Screen on Android (Chrome) and iPhone (Safari), opens full screen at /erp.
  manifest: '/app/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'ভ্রমণচক্র ERP', statusBarStyle: 'default' },
  other: { 'mobile-web-app-capable': 'yes' },
};
export const viewport: Viewport = { themeColor: '#1d2142' };

export default function AdminRoot({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-sand-100 font-sans text-ink-900 antialiased">{children}<ErpAppShell /></body>
    </html>
  );
}
