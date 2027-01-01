// DrillRig offline service worker.
// Built JS/CSS files have content hashes in their names (from Vite), so they never go stale. Pages are asked from
// the server first; with no signal (or half a page) the copy on the phone opens. e2e/offline.e2e.mjs checks all this.
// The live app (drillrig.in/) and the test copy (drillrig.in/beta/) share one website, so each
// keeps its own caches (prefix) and only ever clears its own old ones.
const CACHE_PREFIX = /\/beta\//.test(new URL(self.registration?.scope || self.location.href).pathname) ? 'drillrig-beta-v' : 'drillrig-v';
const CACHE_NAME = `${CACHE_PREFIX}2.41`;
const PRECACHE = [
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
  './signin-lorry.webp',
  './privacy.html',
  './terms.html'
];
// The pages that must open with no signal: kept together with every file they need (keepPage).
const APP = new URL('./', self.registration?.scope || self.location.href);
const REPORT = new URL('./dashboard.html', APP);

// Pinned third-party libraries (icons, PDF & image export), cached so bills can be exported offline.
const CDN_ASSETS = [
  'https://unpkg.com/lucide@1.60.0/dist/umd/lucide.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'
];
const CDN_HOSTS = ['unpkg.com', 'cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

// Files whose name changes when their content changes (main-Ab12Cd34.js, the fonts) and the pinned libraries: the copy
// on the phone is always right, so it is used at once (fast on weak signal, no data used).
const HASHED = /\/assets\/(.+)-[\w-]{8}\.(\w+)$/;
const isFixedFile = (url) => (url.origin === self.location.origin && HASHED.test(url.pathname)) || CDN_ASSETS.includes(url.href) || url.hostname === 'fonts.gstatic.com';
const coming = new Map(); // files on their way: the page and keepPage share one download
function fixedFile(href) {
  if (!coming.has(href)) {
    coming.set(href, (async () => {
      const cache = await caches.open(CACHE_NAME);
      const hit = await cache.match(href);
      if (hit) return hit;
      const res = await fetch(href);
      if (res.status === 200) await cache.put(href, res.clone());
      return res;
    })().finally(() => coming.delete(href)));
  }
  return coming.get(href).then((res) => res.clone());
}

/** One copy of each page: drillrig.in/, /index.html and /?reminders=1 are the same page. */
const pageKey = (url) => url.origin + url.pathname.replace(/\/index\.html$/, '/');
const isPageUrl = (url) => url.origin === self.location.origin && /\/$|\.html?$/.test(url.pathname);
/** Always asks the server whether the page changed: the host lets browsers keep a page 10 minutes. */
const askPage = (url) => fetch(new Request(url.href, { cache: 'no-cache', credentials: 'same-origin' }));
const filesOf = (html, url) => [...html.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)].map((m) => new URL(m[1], url).href);
/**
 * A page goes on the phone only when every file it needs is there (23 Dec 2026: an update that came half, because the
 * signal went, left the app closed until there was signal again). Fails when a file did not come: the page kept
 * before stays, with its own files. True = files of a new version came.
 */
async function keepPage(url, res) {
  const cache = await caches.open(CACHE_NAME);
  const files = filesOf(await res.clone().text(), url);
  const isNew = (await Promise.all(files.map((f) => cache.match(f)))).some((hit) => !hit);
  if (!(await Promise.all(files.map(fixedFile))).every((f) => f.status === 200)) throw new Error('A file of the page did not come');
  await cache.put(pageKey(url), res);
  if (isNew) await dropOldBuilds(cache);
  return isNew;
}
/** Every release used to leave its files on the phone: the two newest of each stay, and all that a kept page needs. */
async function dropOldBuilds(cache) {
  const urls = (await cache.keys()).map((r) => r.url);
  const needed = new Set();
  for (const u of urls) if (isPageUrl(new URL(u))) for (const f of filesOf(await (await cache.match(u)).text(), u)) needed.add(f);
  const byName = new Map();
  for (const u of urls) {
    const m = HASHED.exec(new URL(u).pathname);
    if (m) byName.set(`${m[1]}.${m[2]}`, [...(byName.get(`${m[1]}.${m[2]}`) || []), u]);
  }
  for (const same of byName.values()) for (const u of same.slice(0, -2)) if (!needed.has(u)) await cache.delete(u);
}
/** Get a page and all its files. */
const getPage = (url) => askPage(url).then((res) => { if (res.status !== 200) throw new Error(`${url.pathname} ${res.status}`); return keepPage(url, res); });
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
/** The list of fonts a kept page asks for (Google): a page waits for it before it shows anything, so it is on the phone too. */
async function keepFontsList(url) {
  const cache = await caches.open(CACHE_NAME);
  const html = await (await cache.match(pageKey(url)))?.text() || '';
  for (const m of html.matchAll(/href="(https:\/\/fonts\.googleapis\.com\/[^"]+)"/g)) {
    const href = m[1].replace(/&amp;/g, '&');
    if (await cache.match(href)) continue;
    const res = await fetch(href);
    if (res.status === 200) await cache.put(href, res);
  }
}
/** Copies older versions left behind: the same page under each of its links, and every version check. */
async function tidy() {
  const cache = await caches.open(CACHE_NAME);
  for (const r of await cache.keys()) {
    const u = new URL(r.url);
    if (u.origin === self.location.origin && (/\/(version\.json|index\.html)$/.test(u.pathname) || (isPageUrl(u) && u.search))) await cache.delete(r);
  }
}
/** Weak signal: a page that does not answer in this time opens from the phone; the new one is kept for next time.
 *  It was 4 seconds: with a slow phone that made "Opening took 5 to 10 seconds" of nearly every new version (App errors, 31 Dec 2026). */
const PAGE_WAIT_MS = 1500;
/** No fonts list on the phone and no answer: the page shows with the phone's own letters. */
const FONTS_WAIT_MS = 2500;
const noFonts = () => wait(FONTS_WAIT_MS).then(() => new Response('', { headers: { 'Content-Type': 'text/css' } }));

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil((async () => {
    await (await caches.open(CACHE_NAME)).addAll(PRECACHE);
    await getPage(APP);
    await getPage(REPORT);
    // Files from other servers: a server that does not answer must not stop the rest.
    await Promise.race([Promise.all([...CDN_ASSETS.map(fixedFile), keepFontsList(APP), keepFontsList(REPORT)].map((x) => x.catch(() => {}))), wait(15000)]);
    await tidy().catch(() => {});
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME && k.startsWith(CACHE_PREFIX)).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

/** A page: the newest when it comes whole in time, else the one on the phone (always whole). */
function openPage(event, url) {
  const net = askPage(url);
  const whole = net.then(async (res) => {
    if (res.status === 200 && /html/.test(res.headers.get('content-type') || '')) {
      const isNew = await keepPage(url, res.clone());
      // A new version of the app: the report page's new files too, so it also opens with no signal.
      if (isNew && pageKey(url) === APP.href) event.waitUntil(getPage(REPORT).catch(() => {}));
    }
    return res;
  });
  event.waitUntil(whole.then(() => keepFontsList(url)).catch(() => {}));
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const old = await cache.match(pageKey(url));
    if (!old) return net.catch(async () => (event.request.mode === 'navigate' && await cache.match(APP.href)) || Response.error());
    const res = await Promise.race([whole, wait(PAGE_WAIT_MS).then(() => old)]).catch(() => old);
    return res.status >= 500 ? old : res;
  })());
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  const isSameOrigin = url.origin === self.location.origin;
  if (!isSameOrigin && !CDN_HOSTS.includes(url.hostname)) return;
  // Vite dev server files: never cache. The version check asks the server itself (a copy of each check piled up).
  if (isSameOrigin && /\/@vite|\/src\/|\/node_modules\/|\/version\.json$/.test(url.pathname)) return;
  if (isSameOrigin && /\/b\/(index\.html)?$/.test(url.pathname)) return; // the customers' page (b/index.html) needs the internet anyway: never kept
  if (isSameOrigin && /\/voice\//.test(url.pathname)) return; // the big voice files: the app keeps them itself, in parts (src/features/ask/voiceStore.js)
  if (isSameOrigin && (event.request.mode === 'navigate' || isPageUrl(url))) { openPage(event, url); return; }
  if (isFixedFile(url)) { event.respondWith(fixedFile(url.href)); return; }
  // Pictures and the list of fonts: the copy on the phone at once, a newer one for next time. Asking the server
  // first kept the whole screen white on a weak signal, because a page waits for its fonts list.
  const newer = fetch(isSameOrigin ? event.request : url.href).then(async (res) => {
    if (res.status === 200) await (await caches.open(CACHE_NAME)).put(event.request, res.clone());
    return res;
  });
  event.waitUntil(newer.catch(() => {}));
  event.respondWith(caches.match(event.request).then((hit) => hit || (url.hostname === 'fonts.googleapis.com' ? Promise.race([newer, noFonts()]) : newer)).catch(async () => (await caches.match(event.request, { ignoreSearch: true })) || Response.error()));
});

/** "New update ready" in the app: its files come first, so Update opens the new version at once (src/pwa/updateNotice.js). */
self.addEventListener('message', (event) => {
  if (!event.data || event.data.type !== 'drillrig-get-update') return;
  event.waitUntil(getPage(APP).then(() => true, () => false).then((ok) => {
    if (event.ports[0]) event.ports[0].postMessage(ok);
    return ok ? getPage(REPORT).catch(() => {}) : null;
  }));
});

// Phone reminders (1d-2): one message a day from the server; tap opens Bills with the reminders box.
self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) { d = { body: event.data && event.data.text() }; }
  // ask = a question from staff (SQL 0038): Allow / Don't allow right on the message, proved by this one-time key.
  const asks = typeof d.ask === 'string' && d.ask;
  // Its own picture and buttons (24 Dec 2026): "open" does the same as a tap, "later" only closes the message.
  const pic = /^[a-z0-9-]{1,30}$/.test(d.pic || '') ? `./msg/${d.pic}.png` : './icon-192.png';
  const acts = (Array.isArray(d.acts) ? d.acts : []).filter((x) => x && (x.a === 'open' || x.a === 'later') && x.t).slice(0, 2).map((x) => ({ action: x.a, title: String(x.t).slice(0, 20) }));
  // An open DrillRig loads the new bill / question at once.
  const tellPages = self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => list.forEach((c) => c.postMessage({ type: 'drillrig-alert' }))).catch(() => {});
  event.waitUntil(Promise.all([tellPages, self.registration.showNotification(d.title || 'DrillRig reminders', {
    body: d.body || 'Something is due. Tap to see it.',
    icon: pic,
    badge: './badge-name-96.png',
    tag: d.tag || 'drillrig-reminders',
    renotify: true,
    ...(asks ? { requireInteraction: true, actions: [{ action: 'yes', title: 'Allow' }, { action: 'no', title: "Don't allow" }] } : acts.length ? { actions: acts } : {}),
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
  await self.registration.showNotification(title, { body, icon: n.icon || './icon-192.png', badge: './badge-name-96.png', tag: n.tag, silent: true, data: { url: './?reminders=1' } });
  const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  list.forEach((c) => c.postMessage({ type: 'drillrig-alert' }));
}
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if (event.action === 'later') return;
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
  event.waitUntil(openTap(target, event.notification));
});
/** What the open app has to show for this address. */
function tapMessage(target, n) {
  const q = new URL(target).searchParams;
  if (/^notice-/.test(n.tag || '')) return { type: 'drillrig-open-msg', title: n.title || '', body: n.body || '' };
  if (q.get('openbill')) return { type: 'drillrig-open-bill', id: q.get('openbill') };
  if (q.get('ticket')) return { type: 'drillrig-open-ticket', id: q.get('ticket') };
  return { type: q.get('playapp') ? 'drillrig-open-playapp' : q.get('refer') ? 'drillrig-open-refer' : q.get('reminders') ? 'drillrig-open-reminders' : 'drillrig-open-home', card: q.get('card') || '' };
}
/**
 * The right page (29 Dec 2026). Only the app itself listens: with Full report or the guide in front a tap did nothing, so
 * those go to the address instead. The app answers "ok"; when it does not (asleep, an older version), it loads the address.
 */
async function openTap(target, n) {
  const msg = tapMessage(target, n);
  if (msg.type === 'drillrig-open-msg') {
    target = new URL('./?msg=1', self.registration.scope).href;
    try { await (await caches.open('msg-tap')).put('./last-message', new Response(JSON.stringify({ title: msg.title, body: msg.body }))); } catch (e) { /* the app opens without it */ }
  }
  const list = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter((c) => c.url.startsWith(self.registration.scope) && !/\/admin\.html/.test(c.url));
  const isApp = (c) => /^(index\.html)?$/.test(new URL(c.url).pathname.slice(new URL(self.registration.scope).pathname.length));
  const front = (all) => all.find((c) => c.focused) || all.find((c) => c.visibilityState === 'visible') || all[0];
  const app = front(list.filter(isApp));
  const load = async (c) => { try { const w = (await c.navigate(target)) || c; await w.focus().catch(() => {}); } catch (e) { await self.clients.openWindow(target); } };
  if (!app) return list.length ? load(front(list)) : self.clients.openWindow(target);
  const heard = new Promise((yes) => {
    const ch = new MessageChannel();
    ch.port1.onmessage = () => yes(true);
    setTimeout(() => yes(false), 3000);
    app.postMessage(msg, [ch.port2]);
  });
  await app.focus().catch(() => {});
  if (!(await heard)) await load(app);
}
