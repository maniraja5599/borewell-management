// Same look on every phone (owner, 11 Dec 2026): phones draw the app 430 css px wide and the
// browser zooms it to fit the screen, so a small or big phone (or a changed "Display size")
// shows the same layout. A bit more compact than before (411), and a big screen set to small display
// (Galaxy Ultra / Note, up to 500 wide) keeps its own width: it was blown up to fit (owner, 23 Dec 2026).
// Tablets / desktop / landscape (wider than 500) keep device-width.
import { sizeShare } from './look.js';
export const PHONE_BASE = 430;
// Within 5 of it (iPhone 12-14 Pro Max / Plus: 428) the phone keeps its own width: nothing to fit, so nothing can
// stick out. The owner's iPhone showed 428 of the 430 when the app opened (measured on it, 23 Dec 2026).
const FIT_BELOW = PHONE_BASE - 5;

/** share = the letter size of "Look of the app" (1 = Normal): a page drawn less wide on the same glass has bigger letters. */
export function viewportFor(screenWidth, share = 1) {
    const w = Number(screenWidth) || 0;
    const tail = 'user-scalable=no, viewport-fit=cover';
    if (w > 0 && share !== 1) {
        const page = Math.round((w < FIT_BELOW ? PHONE_BASE : w) * share);
        const fit = Math.floor((w / page) * 1e4) / 1e4;
        return `width=${page}, initial-scale=${fit}, minimum-scale=${fit}, maximum-scale=${fit}, ${tail}`;
    }
    if (w > 0 && w < FIT_BELOW) {
        // The scale is said in full. Without it an iPhone zooms in when a box is tapped and stays big (23 Dec 2026).
        const fit = Math.floor((w / PHONE_BASE) * 1e4) / 1e4;
        return `width=${PHONE_BASE}, initial-scale=${fit}, minimum-scale=${fit}, maximum-scale=${fit}, ${tail}`;
    }
    return `width=device-width, initial-scale=1.0, minimum-scale=1.0, maximum-scale=1.0, ${tail}`;
}

export function initPhoneScale() {
    const meta = document.querySelector('meta[name="viewport"]');
    if (!meta) return;
    let own = false; // this phone would not fit the page: its own width is used
    const apply = () => {
        const next = viewportFor(own ? 0 : screen.width, sizeShare());
        if (meta.getAttribute('content') !== next) meta.setAttribute('content', next);
    };
    apply();
    // An iPhone can keep an old zoom: the page is then wider than the screen and slides left and right (owner,
    // 23 Dec 2026). Looked at when the app opens or comes back: say the size again, and if that does not help
    // use the phone's own width, which always fits.
    const tooWide = () => !!window.visualViewport && document.documentElement.clientWidth > window.visualViewport.width + 1.5;
    const refit = async () => {
        if (refit.busy || own || !tooWide()) return;
        refit.busy = true;
        const wait = (ms) => new Promise((r) => setTimeout(r, ms));
        for (let i = 0; i < 2 && tooWide(); i++) {
            meta.setAttribute('content', viewportFor(0));
            await wait(60);
            apply();
            await wait(250);
        }
        if (tooWide()) { own = true; apply(); }
        refit.busy = false;
    };
    const look = () => [300, 1500].forEach((ms) => setTimeout(refit, ms));
    look();
    window.addEventListener('drillrig:look', () => { own = false; apply(); look(); });
    window.addEventListener('load', look);
    window.addEventListener('pageshow', look);
    window.addEventListener('orientationchange', look);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); });
    window.addEventListener('scroll', () => { if (window.scrollX) window.scrollTo(0, window.scrollY); }, { passive: true });
    screen.orientation?.addEventListener?.('change', apply);
    window.addEventListener('orientationchange', apply);
    window.addEventListener('resize', apply); // a folding phone opened or closed
}
