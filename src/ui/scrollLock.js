// While a popup is open, the page behind it must not move (owner 16 Dec 2026: "popup open la irukum
// pothu background than swipe up/down aguthu"). Popups come in several kinds (sheets, cards, old
// index.html modals shown with display:flex), so one watcher looks for any of them on screen and puts
// html.popup-open on the page; the CSS then stops the page from scrolling. Scrolling inside the popup
// still works.
export const POPUP_SEL = [
    '.tm-overlay', '.sw-overlay', '.rig-sheet-overlay', '.cust-popup-backdrop', '.bpp-overlay',
    '.dup-bill-overlay', '.logo-crop-overlay', '.unsaved-overlay', '.ob-overlay', '.rw-backdrop'
].join(', ');

/** Is this popup on screen? (display:none and hidden ones have no boxes) */
export function shown(node) {
    if (!node?.getClientRects || node.getClientRects().length === 0) return false;
    const cs = getComputedStyle(node);
    return cs.visibility !== 'hidden' && cs.display !== 'none';
}

export function anyPopupOpen(root = document) {
    return [...root.querySelectorAll(POPUP_SEL)].some(shown);
}

export function initScrollLock() {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const html = document.documentElement;
    let queued = false;
    const check = () => {
        queued = false;
        html.classList.toggle('popup-open', anyPopupOpen());
    };
    const later = () => { if (!queued) { queued = true; requestAnimationFrame(check); } };
    new MutationObserver(later).observe(document.body, {
        childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class', 'hidden']
    });
    check();
}
