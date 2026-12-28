// The phone's back button (12 Dec 2026). The Play Store app is a TWA: back goes to the page's
// browser history, and with no history it shuts the app. So while something is open we keep
// one extra history entry; back takes it away, and we close the top thing instead of the app.
//   - sheets (ui/sheet.js) add a handler with pushBack(); the top one runs on back
//   - older pop-ups are closed through their Escape key code (ShellListeners)
// We never call history.back() ourselves: a queued back can cancel a reload that follows it
// (restore backup, sign-in). So after a sheet is closed with its own button the extra entry
// stays; the next back press then only says "Press back again to close the app".

const stack = []; // handlers, last = top
let armed = false; // our extra history entry is there

const OLD_POPUPS = [
    'deleteConfirmModalOverlay', 'crmCustomerFormDrawer', 'custDetailModalOverlay',
    'whatsappPreviewModalOverlay', 'billDetailModalOverlay', 'recordPaymentModalOverlay',
    'rateDetailModalOverlay'
];
// Popups with no Escape code of their own: back presses their ✕ (last in the list = on top).
const CLOSE_BY_BUTTON = [
    ['rateWizardOverlay', 'rwCloseBtn'], ['iosImageSaveModal', 'closeIosImgModalBtn'], ['pwaInstallModalOverlay', 'closePwaInstallModalBtn'],
    ['.logo-crop-overlay', '.lc-x'], ['.dup-bill-overlay', '.dup-bill-x']
];
const find = (s) => (s[0] === '.' ? document.querySelector(s) : document.getElementById(s));
// Not offsetParent: it is always null for these (position: fixed), so back closed the app instead of
// the popup till 22 Dec 2026.
const shown = (id) => { const n = find(id); return Boolean(n && getComputedStyle(n).display !== 'none' && n.getClientRects().length); };
const byButton = () => CLOSE_BY_BUTTON.filter(([id]) => shown(id)).pop();
const oldOpen = () => OLD_POPUPS.some(shown) || Boolean(byButton()) || Boolean(window.boreBillApp?.isBillPreviewOpen);
const anyOpen = () => stack.length > 0 || oldOpen();

function arm() {
    if (armed || !started) return; // admin page etc. do not use the guard
    try { history.pushState({ drBack: 1 }, ''); armed = true; } catch { /* ignore */ }
}

/** Add a back handler (top of the stack). Returns release(), to call when that thing closes. */
export function pushBack(handler) {
    const entry = { handler };
    stack.push(entry);
    arm();
    return function release() {
        const i = stack.indexOf(entry);
        if (i >= 0) stack.splice(i, 1);
    };
}

const escape = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));

function onPop() {
    if (/^#noapp=/.test(location.hash)) return; // a UPI app that is not on the phone (pay/upiApps.js): the page stays open, nobody pressed back
    armed = false;
    if (document.querySelector('.unsaved-overlay') || shown('deleteConfirmModalOverlay')) escape(); // the question on top: back = Escape
    else if (stack.length) stack[stack.length - 1].handler();
    else if (byButton()) find(byButton()[1])?.click();
    else if (oldOpen()) escape();
    else { window.boreBillApp?.showToast?.('Press back again to close the app'); return; }
    setTimeout(() => { if (anyOpen()) arm(); }, 0);
}

let started = false;
/** Once, at start-up. Old pop-ups are opened by taps, so we look after each tap. */
export function initBackGuard() {
    if (started || typeof window === 'undefined') return;
    started = true;
    window.addEventListener('popstate', onPop);
    document.addEventListener('click', () => setTimeout(() => { if (oldOpen()) arm(); }, 0), true);
}

/** For tests. */
