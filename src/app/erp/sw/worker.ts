/**
 * The ERP app's service worker, served by ./route.ts at /erp/sw. It goes through Next.js (not a static file) because
 * Hostinger's CDN serves static .js itself, caches it for a week and drops the Service-Worker-Allowed header.
 */
export const WORKER = String.raw`/* VromonChokro ERP app: offline pages + booking notifications. Scope /erp. */
const VERSION = 'vc-erp-v1';
const SHELL = 'vc-erp-shell-' + VERSION;
const PAGES = 'vc-erp-pages';
const OFFLINE = '/app/offline.html';
const PRECACHE = [OFFLINE, '/app/icon-192.png', '/app/badge-96.png', '/erp/manifest'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('vc-erp-shell-') && k !== SHELL) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => {
  // Sign-out: forget every page this device saved for offline use.
  if (e.data && e.data.type === 'clear') e.waitUntil(caches.delete(PAGES));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Pages: network first so data is always fresh; the last copy is shown when offline.
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res.ok && res.type === 'basic' && url.pathname.startsWith('/erp') && !url.pathname.startsWith('/erp/login') && !res.redirected) {
          const copy = res.clone();
          caches.open(PAGES).then(async (c) => {
            await c.put(url.pathname + url.search, copy);
            const keys = await c.keys();
            for (const k of keys.slice(0, Math.max(0, keys.length - 60))) await c.delete(k);
          });
        }
        return res;
      } catch {
        const hit = (await caches.match(url.pathname + url.search, { cacheName: PAGES })) || (await caches.match(url.pathname, { cacheName: PAGES, ignoreSearch: true }));
        return hit || (await caches.match(OFFLINE)) || new Response('Offline', { status: 503 });
      }
    })());
    return;
  }
  // Built scripts and styles never change under the same name: keep them so saved pages still work offline.
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/app/') || url.pathname.startsWith('/brand/')) {
    e.respondWith((async () => {
      const hit = await caches.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) { const copy = res.clone(); caches.open(SHELL).then((c) => c.put(req, copy)); }
      return res;
    })());
  }
});

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: 'ভ্রমণচক্র ERP', body: e.data ? e.data.text() : '' }; }
  const title = d.title || 'নতুন বুকিং';
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    // An open ERP window plays the chime and shows its own popup right away.
    for (const w of wins) w.postMessage({ type: 'booking', tag: d.tag || null });
    if (self.navigator && 'setAppBadge' in self.navigator) self.navigator.setAppBadge().catch(() => {});
    await self.registration.showNotification(title, {
      body: d.body || '', tag: d.tag || 'booking', renotify: true, icon: '/app/icon-192.png', badge: '/app/badge-96.png',
      vibrate: [120, 60, 120, 60, 200], timestamp: Date.now(), data: { url: d.url || '/erp/bookings' },
      actions: d.tag && d.tag.startsWith('booking-') ? [{ action: 'open', title: 'খুলুন' }] : [],
    });
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target = new URL((e.notification.data && e.notification.data.url) || '/erp', self.location.origin).href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if (new URL(w.url).pathname.startsWith('/erp') && 'focus' in w) {
        await w.focus();
        if ('navigate' in w) { try { await w.navigate(target); } catch { w.postMessage({ type: 'open', url: target }); } }
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});
`;
