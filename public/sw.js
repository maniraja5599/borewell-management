// DrillRig offline service worker.
// Built JS/CSS files have content hashes in their names (from Vite), so they never go stale;
// we fetch network-first and fall back to cache when the rig site has no signal.
// The live app (drillrig.in/) and the test copy (drillrig.in/beta/) share one website, so each
// keeps its own caches (prefix) and only ever clears its own old ones.
const CACHE_PREFIX = /\/beta\//.test(new URL(self.registration?.scope || self.location.href).pathname) ? 'drillrig-beta-v' : 'drillrig-v';
const CACHE_NAME = `${CACHE_PREFIX}2.35`;
const PRECACHE = [
  './',
  './index.html',
  './dashboard.html',
  './manifest.json',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
  './drillrig_logo.png',
  './drillrig_logo_light.webp',
  './drillrig_mark.webp',
  './drillrig_mark_light.webp',
  './signin-rig.webp',
  './developer_profile.jpg',
  './privacy.html',
  './terms.html'
];

// Pinned third-party libraries (icons, PDF & image export), cached so bills can be exported offline.
const CDN_ASSETS = [
  'https://unpkg.com/lucide@1.60.0/dist/umd/lucide.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'
];
const CDN_HOSTS = ['unpkg.com', 'cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(PRECACHE);
      await Promise.all(CDN_ASSETS.map((url) => cache.add(new Request(url, { mode: 'cors' })).catch(() => {})));
      // Also cache the current hashed app bundle so the very first offline launch works
      try {
        const html = await (await fetch('./index.html', { cache: 'no-store' })).text();
        const assets = [...html.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)].map((m) => m[1]);
        await cache.addAll(assets);
      } catch (_) { /* best effort */ }
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME && k.startsWith(CACHE_PREFIX)).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  const isSameOrigin = url.origin === self.location.origin;
  const isCdn = CDN_HOSTS.includes(url.hostname);
  if (!isSameOrigin && !isCdn) return;
  // Vite dev server files: never cache
  if (isSameOrigin && (url.pathname.includes('/@vite') || url.pathname.includes('/src/') || url.pathname.includes('/node_modules/'))) return;

  // Pages (index.html, admin.html, ...) always ask the server whether they changed: the host lets
  // browsers keep a page 10 minutes, which left an old admin page on phones right after a deploy.
  const isPage = isSameOrigin && (event.request.mode === 'navigate' || /\.html?$/.test(url.pathname));
  const req = isPage ? new Request(url.href, { cache: 'no-cache', credentials: 'same-origin' }) : event.request;
  event.respondWith(
    fetch(req)
      .then((networkResponse) => {
        if (networkResponse && (networkResponse.status === 200 || networkResponse.type === 'opaque')) {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseClone));
        }
        return networkResponse;
      })
      .catch(async () => {
        const hit = await caches.match(event.request) || await caches.match(event.request, { ignoreSearch: true });
        if (hit) return hit;
        if (event.request.mode === 'navigate') {
          if (url.pathname.includes('dashboard')) {
            return (await caches.match('./dashboard.html')) || caches.match('./index.html');
          }
          return caches.match('./index.html');
        }
        return Response.error();
      })
  );
});

// Phone reminders (1d-2): one message a day from the server; tap opens Bills with the reminders box.
self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) { d = { body: event.data && event.data.text() }; }
  event.waitUntil(self.registration.showNotification(d.title || 'DrillRig reminders', {
    body: d.body || 'Something is due. Tap to see it.',
    icon: './icon-192.png',
    badge: './icon-192.png',
    tag: d.tag || 'drillrig-reminders',
    renotify: true,
    data: { url: d.url || './?reminders=1' }
  }));
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || './?reminders=1', self.registration.scope).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) {
      if (c.url.startsWith(self.registration.scope) && 'focus' in c) { c.postMessage({ type: 'drillrig-open-reminders' }); return c.focus(); }
    }
    return self.clients.openWindow(target);
  }));
});
