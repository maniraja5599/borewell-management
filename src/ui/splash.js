// The opening picture (logo and the running line) stands on top until every part of the app is ready: nothing behind it can be
// tapped half ready. Then it goes at once. Until 1 Jan 2027 it waited 1.25 seconds more on every phone, and on a slow phone it
// went after 1.5 seconds although the app still needed 5 (index.html has the safety net for a start that never ends).
export const opening = () => typeof document !== 'undefined' && Boolean(document.documentElement?.classList?.contains('is-opening'));
export function endSplash() {
    const splash = document.getElementById('appSplashScreen');
    document.documentElement.classList.remove('is-opening'); // the pages are laid out now, once (index.html)
    window.dispatchEvent(new Event('drillrig:opened'));
    if (!splash) return;
    requestAnimationFrame(() => setTimeout(() => { // the finished page is drawn under it first
        splash.classList.add('fade-out');
        setTimeout(() => splash.remove(), 260);
    }, 0));
}
