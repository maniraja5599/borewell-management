import { within } from './domWatch.js';
import { opening } from './splash.js';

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

/** The popups of the page, without searching the whole page after every change: `seen` takes what has just changed. */
export function popupList(root = document) {
    const known = new Set(root.querySelectorAll(POPUP_SEL));
    return {
        seen(list) {
            for (const m of list) {
                if (m.type === 'attributes') { if (m.attributeName === 'class' && m.target.matches(POPUP_SEL)) known.add(m.target); } else for (const n of m.addedNodes) for (const e of within(n, POPUP_SEL)) known.add(e);
            }
        },
        open() {
            for (const e of known) if (!e.isConnected || !e.matches(POPUP_SEL)) known.delete(e);
            return [...known].some(shown);
        }
    };
}

/** The nearest box around `node`, inside the popup, that can still scroll by itself this way (dy > 0 = finger goes down). */
export function canScrollInside(node, dy) {
    for (let n = node; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
        const room = n.scrollHeight - n.clientHeight;
        if (room > 1 && (n.tagName === 'TEXTAREA' || /auto|scroll/.test(getComputedStyle(n).overflowY))) {
            if (dy > 0 ? n.scrollTop > 0 : n.scrollTop < room - 1) return true;
        }
        if (n.matches?.(POPUP_SEL)) break;
    }
    return false;
}

/**
 * The CSS lock is not enough on an iPhone, nor while the keyboard is up (the phone then slides the whole
 * page under the popup). So a finger moving up or down over a popup only moves the popup's own list
 * (owner, 22 Dec 2026: "swipe panina pinadi iruka screen scroll aguthu").
 */
function holdPage() {
    let x = 0; let y = 0; let mode = '';
    document.addEventListener('touchstart', (e) => { const t = e.touches[0]; x = t.clientX; y = t.clientY; mode = ''; }, { passive: true });
    document.addEventListener('touchmove', (e) => {
        if (mode === 'free' || e.touches.length !== 1 || !document.documentElement.classList.contains('popup-open')) return;
        if (!mode) { // decided once, at the start of the swipe
            const dx = e.touches[0].clientX - x; const dy = e.touches[0].clientY - y;
            if (!dx && !dy) return;
            mode = Math.abs(dx) > Math.abs(dy) || e.target?.matches?.('input[type="range"]') || canScrollInside(e.target, dy) ? 'free' : 'hold';
        }
        if (mode === 'hold' && e.cancelable) e.preventDefault();
    }, { passive: false });
}

/** onChange: called after every change of the page, when a popup may have come or gone (the message box moves then). */
export function initScrollLock(onChange) {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const html = document.documentElement;
    const popups = popupList();
    let queued = false;
    const check = () => {
        queued = false;
        if (opening()) return; // behind the opening picture there is no popup; its going away asks again
        html.classList.toggle('popup-open', popups.open());
        onChange?.();
    };
    const later = () => { if (!queued) { queued = true; requestAnimationFrame(check); } };
    new MutationObserver((list) => { popups.seen(list); later(); }).observe(document.body, {
        childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class', 'hidden']
    });
    check();
    holdPage();
}
