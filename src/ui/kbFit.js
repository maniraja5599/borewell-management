// Keep a bottom sheet fully on screen while the phone keyboard is open.
// Android Chrome pans the whole page to show a low input, which pushed the sheet's
// title, ✕ and Save off the top. With `kb-fit` on <html>, open popups (every bottom sheet)
// are sized to the visible area (visualViewport) and the focused input is scrolled
// inside the sheet instead. Nothing changes when no keyboard is up.
const SHEETS = '.tm-overlay, .sw-overlay, .rig-sheet-overlay, .cust-popup-backdrop';

export function initKbFit() {
    const vv = window.visualViewport;
    if (!vv || initKbFit.done) return;
    initKbFit.done = true;
    const root = document.documentElement;
    let raf = 0;
    const apply = () => {
        raf = 0;
        // Our own number pad (numPad.js) takes room at the bottom like a keyboard.
        const pad = root.classList.contains('np-open') ? parseInt(root.style.getPropertyValue('--np-h'), 10) || 0 : 0;
        const kbUp = pad > 0 || vv.height < window.innerHeight - 120;
        root.classList.toggle('kb-fit', kbUp);
        if (!kbUp) return;
        root.style.setProperty('--kb-vh', `${Math.round(vv.height - pad)}px`);
        root.style.setProperty('--kb-top', `${Math.round(vv.offsetTop)}px`);
        const a = document.activeElement;
        if (a && a.closest?.(SHEETS) && a.matches('input, textarea, select')) {
            a.scrollIntoView({ block: 'nearest' });
        }
    };
    const later = () => { if (!raf) raf = requestAnimationFrame(apply); };
    vv.addEventListener('resize', later);
    vv.addEventListener('scroll', later);
    document.addEventListener('focusin', () => setTimeout(later, 350));
}
