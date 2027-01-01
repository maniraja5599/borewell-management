// "Put DrillRig on your phone" (owner's picks 1A 2A 3B, 31 Dec 2026, canvas "DrillRig front page and install").
//   Android      one tap: Chrome's own box. Chrome has not offered it yet: the two taps in its menu, and the button as soon as it does
//   iPhone       Apple has no install button for a web app: the three taps in Safari, each with a small picture
//   inside WhatsApp, Instagram, Facebook …   those cannot install: open it in the browser first, with "Copy the link"
//   computer, or the other kind of phone     a QR code to scan with that phone
// It comes by itself once on the front page (before the sign-in, because the iPhone's home screen app signs in on its own),
// and in the app as before: from the second day, a week after "Later" (initPwa.js). Styles: src/styles/install-popup.css.
import QRCode from 'qrcode';
import { btn, el, openSheet } from '../ui/sheet.js';
import { svg3d } from '../ui/icons3d.js';
import { anyPopupOpen } from '../ui/scrollLock.js';
import { notePopup } from '../ui/popupDay.js';
import { isInstalledApp } from '../platform/appFeel.js';
import { STORE_URL } from '../features/onboarding/playInvite.js';
import { pendingRefCode } from '../features/team/rewards.js';

/** Turn on when Google has opened DrillRig for everybody on Play Store: then Android goes there. */
export const PLAY_IS_OPEN = false;
const SITE = 'https://drillrig.in/';
const LATER_KEY = 'drillrig_pwa_prompt_dismissed_at'; // "Later": a week without it
const LATER_MS = 7 * 24 * 3600e3;
const FRONT_KEY = 'drillrig_install_front'; // it came by itself on the front page once
const DONE_KEY = 'drillrig_install_done'; // installed, or "Done" on an iPhone: never by itself again
const FRONT_MS = 8000;

const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k, v) => { try { localStorage.setItem(k, String(v)); } catch { /* private window */ } };
export const installAsleep = (now = Date.now()) => Boolean(get(DONE_KEY)) || now - (Number(get(LATER_KEY)) || 0) < LATER_MS;

// ---------- which phone, which browser
const INSIDE = /FBAN|FBAV|FB_IAB|Instagram|Line\/|Snapchat|WhatsApp|GSA\//;
const here = () => ({ ua: navigator.userAgent || '', platform: navigator.platform || '', touch: navigator.maxTouchPoints || 0 });
/** 'ios-safari' | 'ios-ipad' | 'ios-chrome' | 'ios-other' | 'android' | 'android-inside' | 'computer' */
export function phoneKind({ ua, platform, touch } = here()) {
    const ipad = /iPad/.test(ua) || (platform === 'MacIntel' && touch > 1);
    if (ipad || /iPhone|iPod/.test(ua)) {
        if (/CriOS/.test(ua)) return 'ios-chrome';
        if (INSIDE.test(ua) || /FxiOS|EdgiOS|OPiOS|OPT\//.test(ua)) return 'ios-other';
        return ipad ? 'ios-ipad' : 'ios-safari';
    }
    if (/Android/.test(ua)) return INSIDE.test(ua) || /; wv\)/.test(ua) ? 'android-inside' : 'android';
    return 'computer';
}
/** Where Safari keeps Share (tried on iOS 27.3, 31 Dec 2026): 'page' = behind the lines beside the address (27 on), 'dots' = behind ••• (26), 'share' = its own button. */
export function safariWay(ua = here().ua) {
    const v = Number(/Version\/(\d+)/.exec(ua)?.[1] || 0);
    return v >= 27 ? 'page' : v === 26 ? 'dots' : 'share';
}
export const isApple = () => phoneKind().startsWith('ios');

// ---------- the small pictures: the signs as the iPhone shows them (drawn here, the phone's own cannot be used)
const LINE = (d, w = 2) => `fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const SIGN = {
    share: LINE('<path d="M8.5 9.5H7a2 2 0 0 0-2 2V20a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8.5a2 2 0 0 0-2-2h-1.5"/><path d="M12 14.5V2.5"/><path d="m8.5 6 3.5-3.5L15.500 6"/>'),
    add: LINE('<rect x="3" y="3" width="18" height="18" rx="4.5"/><path d="M12 8v8M8 12h8"/>'),
    back: LINE('<path d="m14.500 5-7 7 7 7"/>'),
    next: LINE('<path d="m9.500 5 7 7-7 7"/>'),
    book: LINE('<path d="M12 6.500C10 5 7 4.500 3.500 5v13.500c3.500-.5 6.500 0 8.500 1.500 2-1.500 5-2 8.500-1.500V5C17 4.500 14 5 12 6.500zM12 6.500V20"/>'),
    tabs: LINE('<rect x="8" y="8" width="12.500" height="12.500" rx="3"/><path d="M16 8V6a2.500 2.500 0 0 0-2.500-2.500H6A2.500 2.500 0 0 0 3.500 6v7.500A2.500 2.500 0 0 0 6 16h2"/>'),
    star: LINE('<path d="m12 3.500 2.600 5.300 5.900.8-4.300 4.100 1 5.800-5.200-2.800-5.200 2.800 1-5.800L3.500 9.600l5.900-.8z"/>'),
    page: LINE('<path d="M4 7h16M4 12h16M4 17h10"/>', 2.4),
    down: LINE('<path d="m5 9 7 7 7-7"/>', 2.4),
    again: LINE('<path d="M19.500 12a7.500 7.500 0 1 1-2.500-5.600"/><path d="M12.500 6.500H17.500V1.500"/>'),
    dots: '<svg viewBox="0 0 24 24" width="SIZE" height="SIZE" fill="currentColor" aria-hidden="true"><circle cx="5.500" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="18.500" cy="12" r="2"/></svg>',
    more: '<svg viewBox="0 0 24 24" width="SIZE" height="SIZE" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="2.200"/><circle cx="12" cy="12" r="2.200"/><circle cx="12" cy="19" r="2.200"/></svg>'
};
export const iosSymbol = (name, size = 20) => (SIGN[name].startsWith('<svg') ? SIGN[name] : `<svg viewBox="0 0 24 24" width="SIZE" height="SIZE" ${SIGN[name]}`).replaceAll('SIZE', size);
const html = (tag, cls, inner) => { const e = el(tag, { class: cls }); e.innerHTML = inner; return e; }; // fixed words and pictures of this file only

const bar = (kind, way) => {
    if (kind === 'ios-safari' && way === 'page') return `<div class="ip-pic ip-bar is-new"><i>${iosSymbol('back', 22)}</i><span class="ip-addr"><i class="ip-ring is-round">${iosSymbol('page', 24)}</i>drillrig.in<i>${iosSymbol('again', 19)}</i></span><i>${iosSymbol('tabs', 21)}</i></div>`;
    if (kind === 'ios-safari' && way === 'dots') return `<div class="ip-pic ip-bar is-new"><i>${iosSymbol('back', 22)}</i><span>drillrig.in</span><i class="ip-ring is-round">${iosSymbol('dots', 24)}</i></div>`;
    if (kind === 'ios-safari') return `<div class="ip-pic ip-bar"><i>${iosSymbol('back')}</i><i>${iosSymbol('next')}</i><i class="ip-ring">${iosSymbol('share', 26)}</i><i>${iosSymbol('book')}</i><i>${iosSymbol('tabs')}</i></div>`;
    return `<div class="ip-pic ip-bar is-top"><span>drillrig.in</span><i class="ip-ring">${iosSymbol('share', 26)}</i></div>`;
};
const LIST = `<div class="ip-pic ip-list"><p>Add to Favourites<i>${iosSymbol('star')}</i></p><p class="ip-ring"><b>Add to Home Screen</b><i>${iosSymbol('add', 24)}</i></p></div>`;
const LIST_NEW = `<div class="ip-pic ip-list is-new"><p class="ip-more"><span class="ip-ring is-round">${iosSymbol('down', 24)}</span><b>View More</b></p><p class="ip-ring"><i>${iosSymbol('add', 24)}</i><b>Add to Home Screen</b></p></div>`;
const ADD = '<div class="ip-pic ip-add"><p><span>Cancel</span><b>Add to Home Screen</b><b class="ip-blue ip-ring">Add</b></p><div><img src="./icon-192.png" alt="" width="36" height="36">DrillRig</div></div>';

/** The three taps on an iPhone or iPad: [title, words, picture]. */
export function iosSteps(kind, { signedIn = false, way = safariWay() } = {}) {
    const safari = kind === 'ios-safari'; const newer = safari && way !== 'share';
    const first = safari
        ? {
            page: [`Tap <span class="ip-sign">${iosSymbol('page', 20)}</span> and then Share`, 'It is on the left of the address.'],
            dots: ['Tap ••• and then Share', 'You see Share at once? Tap that.'],
            share: ['Tap Share', `No Share button? Tap <span class="ip-sign">${iosSymbol('page', 16)}</span> or ••• beside the address first.`]
        }[way]
        : ['Tap Share', kind === 'ios-chrome' ? 'At the top, beside the address.' : 'At the top right.'];
    return [
        [...first, bar(kind, way)],
        newer ? ['Tap View More, then Add to Home Screen', '', LIST_NEW] : ['Tap Add to Home Screen', 'Not there? Swipe the list up or tap View More.', LIST],
        ['Tap Add', signedIn ? 'Open DrillRig from your home screen and sign in there with the same Google mail. Your bills are there.' : 'DrillRig is now with your other apps. Open it from there and sign in.', ADD]
    ];
}
const stepList = (steps) => html('ol', 'ip-steps', steps.map(([title, words, pic]) => `<li><b>${title}</b>${pic || ''}<small>${words}</small></li>`).join(''));

// ---------- the parts of the popup
const GOOD = () => html('div', 'ip-good', [['phone-user', 'Opens from the home screen'], ['database-backup', 'Works without signal'], ['bell', 'Reminds you in time']].map(([ic, t]) => `<div>${svg3d(ic, 38)}<span>${t}</span></div>`).join(''));
const copyButton = (s, cls = 'is-green') => {
    const b = btn('Copy the link', { cls: `ip-big ${cls}`, onclick: async () => {
        try { await navigator.clipboard.writeText(SITE); b.textContent = 'Link copied'; } catch { s.say('Type drillrig.in in the browser.'); }
    } });
    return b;
};
function open(title, sub) {
    const s = openSheet({ title, sub, ic: 'download', onClose: () => put(LATER_KEY, Date.now()) }); // the X is "Later" too
    const sheet = s.body.closest('.tt-sheet');
    sheet.classList.add('ip-sheet');
    sheet.querySelector('.tt-tile.is-head')?.replaceWith(el('img', { class: 'ip-icon', src: './icon-192.png', alt: '', width: '48', height: '48' }));
    return s;
}
const later = (s, text = 'Later') => btn(text, { cls: 'ip-later', onclick: () => s.close() });
const foot = (...b) => el('div', { class: 'ip-foot' }, b);

/** Chrome's own box. true = the person said yes. */
async function askChrome() {
    const e = window.deferredInstallPrompt;
    if (!e) return null;
    window.deferredInstallPrompt = null; // it works only once
    try { await e.prompt(); const { outcome } = await e.userChoice; if (outcome === 'accepted') { put(DONE_KEY, 1); return true; } } catch { /* the browser took it back */ }
    return false;
}

function android(auto) {
    const s = open('Put DrillRig on your phone', '');
    const body = el('div', { class: 'ip-body' });
    const draw = () => {
        const ready = Boolean(window.deferredInstallPrompt);
        s.setSub(`${ready ? 'One tap' : 'Two taps'}. No file to download.`);
        body.replaceChildren(GOOD(), ...(ready
            ? [foot(btn('Install', { cls: 'ip-big is-green', onclick: async () => { const yes = await askChrome(); if (yes) done(s, body); else s.close(); } }), later(s))]
            : [html('ol', 'ip-steps', `<li><b>Tap <span class="ip-chip">${iosSymbol('more', 18)}</span> at the top of the browser</b></li><li><b>Tap <span class="ip-chip">Install app</span> or <span class="ip-chip">Add to Home screen</span></b></li>`), foot(later(s, auto ? 'Later' : 'OK'))]));
    };
    const came = () => { if (body.isConnected) draw(); };
    window.addEventListener('drillrig:install-ready', came);
    draw();
    s.body.append(body);
}
function done(s, body) {
    body.replaceChildren(html('div', 'ip-done', `${svg3d('phone-user', 64)}<p>DrillRig is coming to your home screen. Open it from there, like any other app.</p>`), foot(btn('OK', { cls: 'ip-big is-green', onclick: () => s.close() })));
}
function iphone(kind, signedIn) {
    const s = open(kind === 'ios-ipad' ? 'DrillRig on your iPad' : 'DrillRig on your iPhone', kind === 'ios-chrome' ? 'Three steps, once.' : 'Three steps in Safari, once.');
    // A friend's code is in this browser only, the home screen app starts empty: sign in here first.
    if (!signedIn && pendingRefCode()) s.body.append(el('p', { class: 'ip-note', text: 'You came with a friend\'s link. Sign in here first, then do this, so both of you get the reward.' }));
    s.body.append(stepList(iosSteps(kind, { signedIn })), foot(later(s), btn('Done', { cls: 'ip-big is-green', onclick: () => { put(DONE_KEY, 1); s.close(); } })));
}
function inside(kind) {
    const apple = kind === 'ios-other';
    const s = open(apple ? 'Open it in Safari first' : 'Open it in Chrome first', 'This window cannot install an app.');
    s.body.append(html('ol', 'ip-steps', `<li><b>Tap <span class="ip-chip">${iosSymbol(apple ? 'dots' : 'more', 18)}</span> at the top</b><small>${apple ? 'It can also be a compass at the bottom.' : ''}</small></li><li><b>Tap <span class="ip-chip">${apple ? 'Open in Safari' : 'Open in Chrome'}</span></b><small>${apple ? 'Or copy the link below and paste it in Safari.' : 'Or copy the link below and paste it in Chrome.'}</small></li><li><b>Tap <span class="ip-chip">${apple ? 'Add to iPhone' : 'Install'}</span> there</b><small>The same page opens and shows you how.</small></li>`),
        foot(later(s), copyButton(s)));
}
/** On a computer, or for the other kind of phone: scan it with that phone. */
function scan(on, kind) {
    const apple = on === 'iphone'; const name = apple ? 'iPhone' : on === 'android' ? 'Android phone' : 'phone';
    const s = open(`DrillRig on your ${name}`, 'Scan this with the camera of that phone.');
    const qr = el('canvas', { class: 'ip-qr', role: 'img', 'aria-label': 'QR code that opens drillrig.in' });
    QRCode.toCanvas(qr, SITE, { scale: 7, margin: 2, errorCorrectionLevel: 'M', color: { dark: '#10231a', light: '#ffffff' } }, () => { /* the address is below it too */ });
    s.body.append(qr, el('p', { class: 'ip-site', text: 'drillrig.in' }));
    if (apple) s.body.append(el('p', { class: 'ip-then', text: 'Then, on the iPhone:' }), stepList(iosSteps('ios-safari', { way: 'share' })));
    const buttons = [copyButton(s, 'is-line')];
    if (kind === 'computer' && !on && window.deferredInstallPrompt) buttons.unshift(btn('Install on this computer', { cls: 'ip-big is-green', onclick: async () => { await askChrome(); s.close(); } }));
    s.body.append(foot(...buttons));
}

/** on: 'android' / 'iphone' = that button was tapped; auto: it comes by itself. Returns false when there is nothing to show. */
export function openInstall({ on = '', auto = false, signedIn = false } = {}) {
    if (isInstalledApp()) return false;
    const kind = phoneKind(); const apple = kind.startsWith('ios');
    if (kind === 'computer' || (on === 'android' && apple) || (on === 'iphone' && !apple)) {
        if (auto && !window.deferredInstallPrompt) return false;
        scan(on, kind);
    } else if (apple) { if (kind === 'ios-other') inside(kind); else iphone(kind, signedIn); }
    else if (PLAY_IS_OPEN && !auto) window.open(STORE_URL, '_blank', 'noopener');
    else if (kind === 'android-inside') inside(kind);
    else if (!auto && window.deferredInstallPrompt) askChrome(); // the button says "one tap"
    else android(auto);
    return true;
}

/** The front page: once by itself, on a phone, when the person has looked at the page for a little. box = the element that scrolls. */
export function watchFrontInstall(box, wait = FRONT_MS) {
    if (phoneKind() === 'computer' || isInstalledApp() || get(FRONT_KEY) || installAsleep()) return;
    if (isApple() && pendingRefCode()) return; // came with a friend's link: the sign-in first
    let looked = 0;
    const t = setInterval(() => {
        if (!box.isConnected) { clearInterval(t); return; } // signed in, or on the sign-in page
        if (document.hidden || anyPopupOpen() || document.activeElement?.tagName === 'IFRAME') return; // Google's button has the word
        looked += 500;
        if (looked < wait) return;
        clearInterval(t);
        put(FRONT_KEY, 1);
        if (openInstall({ auto: true }) !== false) notePopup();
    }, 500);
}

export function initInstall() {
    window.deferredInstallPrompt = null;
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); window.deferredInstallPrompt = e; window.dispatchEvent(new CustomEvent('drillrig:install-ready')); });
    window.addEventListener('appinstalled', () => { put(DONE_KEY, 1); window.deferredInstallPrompt = null; });
}
