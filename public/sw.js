// DrillRig offline service worker.
// Built JS/CSS files have content hashes in their names (from Vite), so they never go stale;
// we fetch network-first and fall back to cache when the rig site has no signal.
// The live app (drillrig.in/) and the test copy (drillrig.in/beta/) share one website, so each
// keeps its own caches (prefix) and only ever clears its own old ones.
const CACHE_PREFIX = /\/beta\//.test(new URL(self.registration?.scope || self.location.href).pathname) ? 'drillrig-beta-v' : 'drillrig-v';
const CACHE_NAME = `${CACHE_PREFIX}2.41`;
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
  './drillrig_logo.webp',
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

// Files whose name changes when their content changes (main-Ab12Cd34.js) and the pinned libraries: the copy
// on the phone is always right, so it is used at once (fast on weak signal, no data used).
const HASHED = /\/assets\/(.+)-[\w-]{8}\.(\w+)$/;
const isFixedFile = (url) => (url.origin === self.location.origin && HASHED.test(url.pathname)) || CDN_ASSETS.includes(url.href);
/** Keep the two newest of each built file; every release used to leave its old copies on the phone. */
async function dropOldBuilds(cache, url) {
  const m = HASHED.exec(url.pathname);
  if (!m) return;
  const same = (await cache.keys()).filter((r) => {
    const x = HASHED.exec(new URL(r.url).pathname);
    return x && x[1] === m[1] && x[2] === m[2];
  });
  await Promise.all(same.slice(0, -2).map((r) => cache.delete(r)));
}
/** Weak signal: a page that does not answer in this time opens from the phone; the new one is kept for next time. */
const PAGE_WAIT_MS = 4000;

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
  if (isFixedFile(url)) {
    event.respondWith(caches.open(CACHE_NAME).then(async (cache) => {
      const hit = await cache.match(event.request);
      if (hit) return hit;
      const res = await fetch(event.request);
      if (res.status === 200) { await cache.put(event.request, res.clone()); await dropOldBuilds(cache, url); }
      return res;
    }));
    return;
  }
  const req = isPage ? new Request(url.href, { cache: 'no-cache', credentials: 'same-origin' }) : event.request;
  const net = fetch(req);
  const quick = event.request.mode === 'navigate'
    ? new Promise((resolve) => setTimeout(() => caches.match(event.request, { ignoreSearch: true }).then(resolve), PAGE_WAIT_MS)).then((hit) => hit || net)
    : net;
  const kept = net
      .then((networkResponse) => {
        if (networkResponse && (networkResponse.status === 200 || networkResponse.type === 'opaque')) {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseClone));
        }
        return networkResponse;
      });
  event.waitUntil(kept.catch(() => {}));
  event.respondWith(
    Promise.race([kept, quick])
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
  // ask = a question from staff (SQL 0038): Allow / Don't allow right on the message, proved by this one-time key.
  const asks = typeof d.ask === 'string' && d.ask;
  // An open DrillRig loads the new bill / question at once.
  const tellPages = self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => list.forEach((c) => c.postMessage({ type: 'drillrig-alert' }))).catch(() => {});
  event.waitUntil(Promise.all([tellPages, self.registration.showNotification(d.title || 'DrillRig reminders', {
    body: d.body || 'Something is due. Tap to see it.',
    icon: './icon-192.png',
    badge: './badge-96.png',
    tag: d.tag || 'drillrig-reminders',
    renotify: true,
    ...(asks ? { requireInteraction: true, actions: [{ action: 'yes', title: 'Allow' }, { action: 'no', title: "Don't allow" }] } : {}),
    data: { url: d.url || './?reminders=1', ask: asks || null }
  })]));
});
const PUSH_FN = 'https://xfmienkhenkykgljprsk.supabase.co/functions/v1/drillrig-push';
/** Allow / Don't allow tapped on the message: send the answer, then say what happened. */
async function answerFromMessage(n, yes) {
  let title = 'Your answer was not sent';
  let body = 'Tap here to open DrillRig and answer there.';
  try {
    const res = await fetch(PUSH_FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: 'answer', key: n.data.ask, yes }) });
    const r = await res.json();
    if (r.ok && r.already) { title = r.status === 'yes' ? 'Already allowed' : r.status === 'no' ? 'Already refused' : 'Taken back'; body = r.answered_by ? `${r.answered_by} answered first.` : 'The question was taken back.'; }
    else if (r.ok) { title = yes ? 'Allowed' : 'Not allowed'; body = `${r.by} is told now. ${n.body}`; }
    else if (r.error) { body = r.error; }
  } catch (e) { /* no internet: the text above */ }
  await self.registration.showNotification(title, { body, icon: './icon-192.png', badge: './badge-96.png', tag: n.tag, silent: true, data: { url: './?reminders=1' } });
  const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  list.forEach((c) => c.postMessage({ type: 'drillrig-alert' }));
}
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if ((event.action === 'yes' || event.action === 'no') && event.notification.data && event.notification.data.ask) {
    event.waitUntil(answerFromMessage(event.notification, event.action === 'yes'));
    return;
  }
  const target = new URL((event.notification.data && event.notification.data.url) || './?reminders=1', self.registration.scope).href;
  // The super admin's 9 PM message opens the admin page, never the Notifications page of an open app.
  if (/\/admin\.html/.test(target)) {
    event.waitUntil(self.clients.matchAll({ type: 'window' }).then((list) => {
      const c = list.find((x) => /\/admin\.html/.test(x.url));
      return c ? c.navigate(target).then((w) => (w || c).focus()).catch(() => self.clients.openWindow(target)) : self.clients.openWindow(target);
    }));
    return;
  }
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) {
      if (c.url.startsWith(self.registration.scope) && 'focus' in c) { const q = new URL(target).searchParams; const bill = q.get('openbill'); c.postMessage(bill ? { type: 'drillrig-open-bill', id: bill } : { type: q.get('playapp') ? 'drillrig-open-playapp' : q.get('refer') ? 'drillrig-open-refer' : q.get('reminders') ? 'drillrig-open-reminders' : 'drillrig-open-home' }); return c.focus(); }
    }
    return self.clients.openWindow(target);
  }));
});
