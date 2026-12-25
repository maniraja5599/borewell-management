// Keep a bottom sheet fully on screen while the phone keyboard is open.
// Android Chrome pans the whole page to show a low input, which pushed the sheet's
// title, ✕ and Save off the top. With `kb-fit` on <html>, open popups (every bottom sheet)
// are sized to the visible area (visualViewport) and the focused input is scrolled
// inside the sheet instead. Nothing changes when no keyboard is up.
// The popup never leaves the bottom of the screen: it only gets an empty part as tall as the keyboard (--kb-h), behind
// it. An iPhone goes on giving the small height after its keyboard has gone (also after coming back to the app): popups
// then stood in the middle of the screen with the page bright below them (owner, 25 Dec 2026). So the keyboard counts
// as open only while a text box has the focus, and with a popup open only a box inside it.
import { POPUP_SEL, anyPopupOpen } from './scrollLock.js';

const SHEETS = '.tm-overlay, .sw-overlay, .rig-sheet-overlay, .cust-popup-backdrop';
const NO_KEYS = /^(checkbox|radio|button|submit|reset|file|range|color|hidden|image)$/;
const isTextBox = (n) => !!n && (n.isContentEditable || (/^(INPUT|TEXTAREA|SELECT)$/.test(n.tagName || '') && !NO_KEYS.test(n.type || '')));

/**
 * How popups fit now: { up, top, visible, below }. Pure.
 * full = the page's height, vh / off = what the phone says is visible, pad = our own number pad, typing = a text box
 * that can have the phone's keyboard has the focus, ios = our pad is open there only without the phone's keyboard.
 */
export function kbSpace({ full, vh, off = 0, pad = 0, typing = false, ios = false }) {
    const real = vh < full - 120 && (pad > 0 ? !ios : typing);
    if (!real && pad <= 0) return { up: false, top: 0, visible: Math.round(full), below: 0 };
    const top = real ? Math.max(0, Math.round(off)) : 0;
    const visible = Math.round((real ? vh : full) - pad);
    return { up: true, top, visible, below: Math.max(0, Math.round(full) - top - visible) };
}

export function initKbFit() {
    const vv = window.visualViewport;
    if (!vv || initKbFit.done) return;
    initKbFit.done = true;
    const root = document.documentElement;
    let raf = 0;
    const apply = () => {
        raf = 0;
        const a = document.activeElement;
        const box = isTextBox(a);
        const popup = box && !a.closest(POPUP_SEL) ? anyPopupOpen() : false;
        // Our own number pad (numPad.js) takes room at the bottom like a keyboard.
        const pad = root.classList.contains('np-open') ? parseInt(root.style.getPropertyValue('--np-h'), 10) || 0 : 0;
        const s = kbSpace({ full: window.innerHeight, vh: vv.height, off: vv.offsetTop, pad, typing: box && !popup, ios: root.classList.contains('ios-device') });
        root.classList.toggle('kb-fit', s.up);
        if (!s.up) return;
        root.style.setProperty('--kb-vh', `${s.visible}px`);
        root.style.setProperty('--kb-top', `${s.top}px`);
        root.style.setProperty('--kb-h', `${s.below}px`);
        if (box && a.closest(SHEETS)) a.scrollIntoView({ block: 'nearest' });
    };
    const later = () => { if (!raf) raf = requestAnimationFrame(apply); };
    vv.addEventListener('resize', later);
    vv.addEventListener('scroll', later);
    document.addEventListener('focusin', () => setTimeout(later, 350));
    // Not at once: the tap that takes the focus away must still land on its button.
    document.addEventListener('focusout', () => setTimeout(later, 350));
    const back = () => { if (document.visibilityState !== 'hidden') { later(); setTimeout(later, 700); } };
    document.addEventListener('visibilitychange', back);
    window.addEventListener('pageshow', back);
}
