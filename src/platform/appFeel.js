// Installed app (Play Store app or "Add to home screen"): behave like an app, not a web page.
// A long press no longer opens Chrome's link / image menu or selects words (owner, 7 Dec 2026).
// Typing boxes keep copy / paste. The website in a normal browser tab is not changed.

const EDITABLE = 'input, textarea, select, [contenteditable=""], [contenteditable="true"], .allow-select';

export function isInstalledApp(win = window) {
    try {
        if (win.navigator?.standalone === true) return true; // iPhone home screen
        if (String(win.document?.referrer || '').startsWith('android-app://')) return true; // Play Store app
        return ['standalone', 'fullscreen', 'minimal-ui'].some((m) => win.matchMedia?.(`(display-mode: ${m})`).matches);
    } catch { return false; }
}

export function initAppFeel() {
    if (typeof document === 'undefined' || !isInstalledApp()) return;
    document.documentElement.classList.add('is-app');
    // Long press: no browser menu (Open in new tab, Copy link, Download image …), except in typing boxes.
    document.addEventListener('contextmenu', (e) => {
        if (e.target?.closest?.(EDITABLE)) return;
        e.preventDefault();
    }, { capture: true });
    // Pictures and links cannot be dragged out like on a web page.
    document.addEventListener('dragstart', (e) => {
        if (e.target?.closest?.('img, a')) e.preventDefault();
    }, { capture: true });
}
