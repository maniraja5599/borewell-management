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
const shown = (id) => { const n = document.getElementById(id); return Boolean(n && n.style.display !== 'none' && n.offsetParent !== null); };
const oldOpen = () => OLD_POPUPS.some(shown) || Boolean(window.boreBillApp?.isBillPreviewOpen);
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
    armed = false;
    if (document.querySelector('.unsaved-overlay')) escape(); // "Save your changes?" box: back = Escape
    else if (stack.length) stack[stack.length - 1].handler();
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
export function _backState() { return { depth: stack.length, armed }; }
