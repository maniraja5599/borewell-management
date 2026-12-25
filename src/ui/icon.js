// Same line icons as the rest of the app (lucide, loaded in index.html) for screens built in JS.
// icon('truck') gives an <i data-lucide> placeholder; paintIcons() turns new ones into SVG.

export function icon(name, cls = 'icon-xs') {
    const i = document.createElement('i');
    i.setAttribute('data-lucide', name === 'rig' || name === 'support' ? 'truck' : name); // our lorries have only 3D pictures (icons3d.js)
    i.setAttribute('aria-hidden', 'true');
    if (cls) i.className = cls;
    return i;
}

/**
 * Draw the line icons that are not drawn yet. lucide draws every icon of the page again each time (130 and more), which
 * made each tap wait on a slow phone (owner, 25 Dec 2026: "Next takes time"); so it only gets the new ones.
 */
export function drawIcons() {
    const L = typeof window === 'undefined' ? null : window.lucide;
    if (typeof L?.createIcons !== 'function') return;
    try {
        const fresh = [...document.querySelectorAll('[data-lucide]')].filter((n) => !(n.tagName.toLowerCase() === 'svg' && n.classList.contains(`lucide-${n.getAttribute('data-lucide')}`)));
        if (!fresh.length) return;
        L.createIcons({ root: { querySelectorAll: (q) => (q === '[data-lucide]' ? fresh : []) } });
    } catch { /* icons are decoration only */ }
}

/** The icon file comes from another server: draw now if it is here, and again when it comes (or never: the page works without). */
export function iconsWhenReady() {
    paintIcons();
    if (!window.lucide) document.querySelector('script[src*="/lucide@"]')?.addEventListener('load', paintIcons, { once: true });
}

let queued = false;
export function paintIcons() {
    if (queued || typeof window === 'undefined') return;
    queued = true;
    requestAnimationFrame(() => {
        queued = false;
        drawIcons();
    });
}
