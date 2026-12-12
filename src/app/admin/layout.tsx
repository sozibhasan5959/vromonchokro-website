import '@fontsource/hind-siliguri/400.css';
import '@fontsource/hind-siliguri/500.css';
import '@fontsource/hind-siliguri/600.css';
import '@fontsource/hind-siliguri/700.css';
import '../globals.css';
import type { Metadata, Viewport } from 'next';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: { default: 'Admin | VromonChokro', template: '%s | VromonChokro Admin' },
  robots: { index: false, follow: false },
  icons: { icon: '/icon.png' },
};
export const viewport: Viewport = { themeColor: '#0c3326' };

export default function AdminRoot({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-sand-100 font-sans text-ink-900 antialiased">{children}</body>
    </html>
  );
}
