// Same look on every phone (owner, 11 Dec 2026): phones draw the app 430 css px wide and the
// browser zooms it to fit the screen, so a small or big phone (or a changed "Display size")
// shows the same layout. A bit more compact than before (411), and a big screen set to small display
// (Galaxy Ultra / Note, up to 500 wide) keeps its own width: it was blown up to fit (owner, 23 Dec 2026).
// Tablets / desktop / landscape (wider than 500) keep device-width.
export const PHONE_BASE = 430;

export function viewportFor(screenWidth) {
    const w = Number(screenWidth) || 0;
    const tail = 'user-scalable=no, viewport-fit=cover';
    if (w > 0 && w < PHONE_BASE) {
        // The scale is said in full. Without it an iPhone zooms in when a box is tapped and stays big (23 Dec 2026).
        const fit = Math.floor((w / PHONE_BASE) * 1e4) / 1e4;
        return `width=${PHONE_BASE}, initial-scale=${fit}, minimum-scale=${fit}, maximum-scale=${fit}, ${tail}`;
    }
    return `width=device-width, initial-scale=1.0, minimum-scale=1.0, maximum-scale=1.0, ${tail}`;
}

export function initPhoneScale() {
    const meta = document.querySelector('meta[name="viewport"]');
    if (!meta) return;
    const apply = () => {
        const next = viewportFor(screen.width);
        if (meta.getAttribute('content') !== next) meta.setAttribute('content', next);
    };
    apply();
    screen.orientation?.addEventListener?.('change', apply);
    window.addEventListener('orientationchange', apply);
    window.addEventListener('resize', apply); // a folding phone opened or closed
}
