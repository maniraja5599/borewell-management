// "Open this page" and "something new came": said to the open app by the service worker (public/sw.js) in a browser and in the
// Play Store app, and by the iPhone app itself (platform/iosPush.js), which has no service worker. One place to listen for both.
const own = new Set();
export function onSwMessage(fn) {
    own.add(fn);
    if (typeof navigator !== 'undefined') navigator.serviceWorker?.addEventListener?.('message', fn);
}
export function tellApp(data) {
    for (const fn of [...own]) { try { fn({ data }); } catch (e) { console.error(e); } }
}
