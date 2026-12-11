// Same look on every phone (owner, 11 Dec 2026): phones draw the app 411 css px wide and the
// browser zooms it to fit the screen, so a small or big phone (or a changed "Display size")
// shows the same layout. Tablets / desktop / landscape (wider than 500) keep device-width.
export const PHONE_BASE = 411;

export function viewportFor(screenWidth) {
    const w = Number(screenWidth) || 0;
    const tail = 'user-scalable=no, viewport-fit=cover';
    if (w > 0 && w <= 500 && w !== PHONE_BASE) return `width=${PHONE_BASE}, ${tail}`;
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
}
