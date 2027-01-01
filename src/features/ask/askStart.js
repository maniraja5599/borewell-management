// Ask DrillRig, what the app needs at its start: the button at the top right with Chittu on it. The page itself (askPage.js), the
// words and the trained part come only when they are wanted; a few seconds after the start they are fetched quietly, so that the
// first tap is quick and it works without signal.
import { noteError } from '../../cloud/errorLog.js';
import { liveFace } from './chittu.js';

let page = null;
const load = () => (page ||= import('./askPage.js').catch((e) => { page = null; throw e; }));

/** Chittu on the button, in the chosen colour. */
export function paintButton() {
    const b = document.getElementById('headerDashboardBtn');
    if (!b) return;
    b.classList.add('is-chittu');
    b.title = 'Ask DrillRig'; b.setAttribute('aria-label', 'Ask DrillRig');
    b.replaceChildren(liveFace());
}
export function initAsk(app) {
    app.openAsk = (o) => load().then((m) => m.openAsk(app, o)).catch((e) => { noteError(e, 'ask open'); app.showToast?.('Could not open. Check the internet and try again.', 'warning'); });
    paintButton();
    document.getElementById('headerDashboardBtn')?.addEventListener('click', (e) => { e.preventDefault(); app.openAsk(); });
    setTimeout(() => load().then((m) => { m.startVisits(app); m.startTricks(); }).catch(() => {}), 6000);
}
