// Phone alerts in the iPhone app (1 Jan 2027). Apple's own messages instead of the browser's: the app asks the iPhone for its
// address, the server sends there (functions/drillrig-push/apns.js), a tap opens the same page as in a browser.
import { inIosApp, SITE } from './iosApp.js';
import { tellApp } from '../pwa/swMessages.js';

const plugin = () => window.Capacitor?.Plugins?.DrillRig;
let allowed = 'default';
export const iosPermission = () => allowed;
export const canIosPush = () => inIosApp() && Boolean(plugin()?.pushOn);

/** The address of this iPhone, as the web's own subscription: { endpoint, keys }. quiet = without asking the person. */
export async function iosAddress({ quiet = false } = {}) {
    const r = await plugin().pushOn({ quiet });
    allowed = r.permission || allowed;
    return r.endpoint ? { endpoint: r.endpoint, keys: { p256dh: 'apple-push-in.drillrig.app', auth: r.auth } } : null;
}
export const iosPushOff = () => plugin().pushOff();

/** What the app has to show for this message: the same as tapMessage in public/sw.js (tests/iosPush.test.js compares them). */
export function tapFor({ url = '', tag = '', title = '', body = '' } = {}) {
    const q = new URL(url || './?reminders=1', SITE).searchParams;
    if (/^notice-/.test(tag)) return { type: 'drillrig-open-msg', title, body };
    if (q.get('openbill')) return { type: 'drillrig-open-bill', id: q.get('openbill') };
    if (q.get('ticket')) return { type: 'drillrig-open-ticket', id: q.get('ticket') };
    return { type: q.get('playapp') ? 'drillrig-open-playapp' : q.get('refer') ? 'drillrig-open-refer' : q.get('reminders') ? 'drillrig-open-reminders' : 'drillrig-open-home', card: q.get('card') || '' };
}
function tapped(m) {
    const to = new URL(m.url || './?reminders=1', SITE);
    if (/\/admin\.html$/.test(to.pathname)) { window.open(to.href, '_blank'); return; } // the super admin is not in the app
    // Opened by the tap: every page needs a moment to be there.
    setTimeout(() => tellApp(tapFor(m)), performance.now() < 5000 ? 1800 : 0);
}
export function initIosPush() {
    if (!canIosPush()) return;
    plugin().pushState().then((r) => { allowed = r.permission || allowed; }).catch(() => {});
    plugin().addListener('pushTap', tapped);
    plugin().addListener('pushShown', () => tellApp({ type: 'drillrig-alert' }));
}
