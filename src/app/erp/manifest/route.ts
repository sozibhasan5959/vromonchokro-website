export const dynamic = 'force-static';

/** /erp/manifest: makes the ERP installable (Add to Home Screen). Served by Next.js so the content type is right on Hostinger. */
const MANIFEST = {
  "id": "/erp",
  "name": "ভ্রমণচক্র ERP",
  "short_name": "ভ্রমণচক্র ERP",
  "description": "VromonChokro bookings, payments and team: with instant booking alerts.",
  "lang": "bn",
  "start_url": "/erp?source=app",
  "scope": "/erp",
  "display": "standalone",
  "orientation": "any",
  "background_color": "#1d2142",
  "theme_color": "#1d2142",
  "icons": [
    {
      "src": "/app/icon-192.png",
      "sizes": "192x192",
      "type": "image/png",
      "purpose": "any"
    },
    {
      "src": "/app/icon-512.png",
      "sizes": "512x512",
      "type": "image/png",
      "purpose": "any"
    },
    {
      "src": "/app/maskable-512.png",
      "sizes": "512x512",
      "type": "image/png",
      "purpose": "maskable"
    }
  ],
  "shortcuts": [
    {
      "name": "Bookings",
      "url": "/erp/bookings",
      "icons": [
        {
          "src": "/app/icon-192.png",
          "sizes": "192x192"
        }
      ]
    },
    {
      "name": "New booking",
      "url": "/erp/bookings/new",
      "icons": [
        {
          "src": "/app/icon-192.png",
          "sizes": "192x192"
        }
      ]
    }
  ]
};

export function GET() {
  return new Response(JSON.stringify(MANIFEST), {
    headers: { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
}
