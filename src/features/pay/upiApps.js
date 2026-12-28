// The UPI apps on the Pay page (owner, 28 Dec 2026): PhonePe, Google Pay, Paytm or another UPI app, each opens that app at once with the
// amount in it. When the app is not on the phone we say so and nothing is lost. A computer has no UPI app: there the QR code is shown.
//   Android  an intent with the name of the app; a missing app comes back to this page as #noapp=<key> (else Chrome opens the Play Store)
//   iPhone   the address of the app itself; Safari never tells whether it is there, so we ask when the page did not go away
import { el } from '../../ui/sheet.js';
import { slot3d } from '../../ui/icons3d.js';
import { upiLink } from './payMath.js';

export const UPI_APPS = [
    { key: 'phonepe', name: 'PhonePe', android: 'com.phonepe.app', ios: 'phonepe://pay' },
    { key: 'gpay', name: 'Google Pay', android: 'com.google.android.apps.nbu.paisa.user', ios: 'gpay://upi/pay' },
    { key: 'paytm', name: 'Paytm', android: 'net.one97.paytm', ios: 'paytmmp://pay' },
    { key: 'other', name: 'Other UPI app' }
];
const NOAPP = 'noapp';
const nameOf = (key) => UPI_APPS.find((x) => x.key === key)?.name || 'The app';

/** 'android' | 'ios' | '' (a computer). Pure. */
export function phoneKind(nav = navigator) {
    const ua = nav.userAgent || '';
    if (/android/i.test(ua)) return 'android';
    return /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && nav.maxTouchPoints > 1) ? 'ios' : '';
}

/** The address that opens this app with the amount. page = the address of this page without its # part. Pure. */
export function appLink(app, amount, kind, page) {
    const upi = upiLink(amount);
    const query = upi.slice(upi.indexOf('?') + 1);
    if (kind === 'android' && app.android) return `intent://pay?${query}#Intent;scheme=upi;package=${app.android};S.browser_fallback_url=${encodeURIComponent(`${page}#${NOAPP}=${app.key}`)};end`;
    return kind === 'ios' && app.ios ? `${app.ios}?${query}` : upi;
}

/** Which app was not there: the key in "#noapp=paytm", else ''. Pure. */
export const missingApp = (hash) => { const key = new RegExp(`^#${NOAPP}=(\\w+)$`).exec(hash || '')?.[1] || ''; return UPI_APPS.some((x) => x.key === key) ? key : ''; };
export const missingText = (key) => `${nameOf(key)} is not on this phone. Choose another app or the QR code.`;
const askText = (key) => (key === 'other' ? 'No UPI app opened. Use the QR code or copy the UPI ID.' : `Did ${nameOf(key)} not open? It may not be on this phone. Choose another app or the QR code.`);

/**
 * The buttons. amount in rupees; onGo(key): tapped; onAway(): the phone went to the UPI app; onMissing(key): it is not there (or nothing opened).
 * Returns { box, stop } (stop: the page is closed or changed).
 */
export function upiAppButtons({ amount, onGo, onAway, onMissing }) {
    const kind = phoneKind();
    const msg = el('p', { class: 'py-noapp', role: 'alert', hidden: true });
    let timer = 0; let last = '';
    const say = (text) => { msg.textContent = text; msg.hidden = !text; };
    const missing = (key, text) => { clearTimeout(timer); last = ''; say(text); onMissing?.(key); };
    const back = () => {
        const key = missingApp(location.hash);
        if (!key) return;
        history.replaceState(history.state, '', location.pathname + location.search);
        missing(key, missingText(key));
    };
    const away = () => { if (document.visibilityState === 'hidden' && last) { clearTimeout(timer); last = ''; onAway?.(); } };
    window.addEventListener('hashchange', back);
    document.addEventListener('visibilitychange', away);
    const box = el('div', { class: 'py-apps-box' }, [
        el('div', { class: 'py-apps', role: 'group', 'aria-label': 'Pay with' }, UPI_APPS.map((x) => el('a', {
            class: `py-app is-${x.key}`, href: appLink(x, amount, kind, location.href.split('#')[0]),
            onclick: () => { say(''); last = x.key; onGo?.(x.key); clearTimeout(timer); timer = setTimeout(() => { if (last && document.visibilityState === 'visible') missing(x.key, askText(x.key)); }, 3000); }
        }, [x.android ? el('i', { class: 'py-app-ic', 'aria-hidden': 'true' }) : slot3d('py-app-ic is-art', 'indian-rupee', 30), el('span', { text: x.name })]))), msg]);
    return { box, stop: () => { clearTimeout(timer); window.removeEventListener('hashchange', back); document.removeEventListener('visibilitychange', away); } };
}
