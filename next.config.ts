import type { NextConfig } from 'next';

const isProd = process.env.NODE_ENV === 'production';

// Content Security Policy. Next.js hydration needs inline scripts, so script-src keeps 'unsafe-inline';
// everything else is locked to this site plus the few third parties the site really uses
// (Google Analytics when configured, Google Maps and YouTube/Facebook embeds).
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isProd ? '' : " 'unsafe-eval'"} https://www.googletagmanager.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "media-src 'self' blob: https:",
  "connect-src 'self' https://www.google-analytics.com https://*.google-analytics.com https://www.googletagmanager.com https://api.cloudinary.com",
  'frame-src https://www.google.com https://www.youtube.com https://www.youtube-nocookie.com https://www.facebook.com https://web.facebook.com https://www.instagram.com https://www.tiktok.com https://player.cloudinary.com',
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
  ...(isProd ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }] : []),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Lint runs in development and CI (npm run lint). A stray lint error must never block a hosting build.
  eslint: { ignoreDuringBuilds: true },
  // Hostinger runs `next start` as a persistent Node.js process; no Vercel-specific features are used.
  images: {
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 828, 1080, 1280, 1600, 1920],
    minimumCacheTTL: 60 * 60 * 24 * 30,
    remotePatterns: [{ protocol: 'https', hostname: 'res.cloudinary.com' }],
  },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      // The ERP app's service worker controls /erp (not only /erp/...) and must never be served stale.
      { source: '/erp/sw.js', headers: [{ key: 'Service-Worker-Allowed', value: '/erp' }, { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' }, { key: 'Content-Type', value: 'application/javascript; charset=utf-8' }] },
      { source: '/app/manifest.webmanifest', headers: [{ key: 'Content-Type', value: 'application/manifest+json; charset=utf-8' }, { key: 'Cache-Control', value: 'public, max-age=3600' }] },
      { source: '/seed/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      // Staff may attach their GPS position to a status update, so the ERP (only) may ask for location.
      { source: '/erp/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }, { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self), payment=()' }] },
    ];
  },
  async redirects() {
    // Pattern redirects from the old WordPress URLs. One-off URLs live in the `redirects` table (Admin > SEO > Redirects).
    return [
      { source: '/tour-packages/:slug', destination: '/tours/:slug', permanent: true },
      { source: '/visa-services/:slug', destination: '/visa/:slug', permanent: true },
    ];
  },
};

export default nextConfig;
