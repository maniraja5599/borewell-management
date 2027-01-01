// "There is more on the right" (owner, 29 Dec 2026: nobody swipes the shortcuts): when Home opens, the shortcut bar slides
// a little to the left and back by itself. A finger on it stops it at once. After the person has swiped it 3 times by
// hand they know, and it rests. A soft edge stays while there is more to see.
import { lessMovement } from '../../ui/look.js';
import { storage } from '../../data/storage.js';

export const SEEN_KEY = 'drillrig_quick_swiped'; // how many times swiped by hand on this phone
const ENOUGH = 3;
const FAR = 132; // px: two pictures
const TIME = 1500;

/** Where the bar is at this part (0 to 1) of the time: out, a short rest, back. (pure) */
export function hintAt(part, far) {
    const ease = (x) => (x < 0.5 ? 2 * x * x : 1 - ((-2 * x + 2) ** 2) / 2);
    if (part <= 0 || part >= 1) return 0;
    if (part < 0.42) return far * ease(part / 0.42);
    return part < 0.55 ? far : far * (1 - ease((part - 0.55) / 0.45));
}

export function initQuickHint(bar) {
    let run = 0; let from = null;
    const times = () => Number(storage.getRaw(SEEN_KEY)) || 0;
    const stop = () => { if (run) cancelAnimationFrame(run); run = 0; };
    const room = () => bar.scrollWidth - bar.clientWidth;
    const edge = () => bar.classList.toggle('is-more', room() - bar.scrollLeft > 6);
    bar.addEventListener('scroll', edge, { passive: true });
    window.addEventListener('resize', edge);
    bar.addEventListener('pointerdown', () => { stop(); from = bar.scrollLeft; });
    bar.addEventListener('wheel', stop, { passive: true });
    const lift = () => {
        if (from !== null && Math.abs(bar.scrollLeft - from) > 40) try { storage.setRaw(SEEN_KEY, String(times() + 1)); } catch { /* it moves again next time */ }
        from = null;
    };
    for (const ev of ['pointerup', 'touchend']) bar.addEventListener(ev, lift);
    /** Home was opened. */
    return () => {
        stop(); bar.scrollLeft = 0; edge();
        if (bar.hidden || times() >= ENOUGH || room() < 24 || lessMovement()) return;
        const far = Math.min(FAR, room()); const start = performance.now() + 350;
        const step = (now) => {
            const part = (now - start) / TIME;
            if (bar.hidden || part >= 1) { bar.scrollLeft = 0; run = 0; return; }
            bar.scrollLeft = hintAt(part, far);
            run = requestAnimationFrame(step);
        };
        run = requestAnimationFrame(step);
    };
}
