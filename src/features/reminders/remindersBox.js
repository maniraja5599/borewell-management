// Reminders (16 Dec 2026, owner 1-A / 2-C / 3-A + bell B1): the reminder cards (storage, papers,
// service, EMI, pay, low stock, bits, diesel, work details, readings, set-up) no longer sit in a box on
// Bills. They live in ONE list, most urgent first, that is shown on the Notifications page (🔔 in the
// top bar, the line on Bills, or a tap on the phone message). Each card keeps its own logic, buttons
// and "Later": this only orders and counts them, and lends the list to the page while it is open.
import { el } from '../../ui/sheet.js';
import { isViewer } from '../../cloud/access.js';

export const ORDER = ['storageCard', 'paperDueCard', 'serviceDueCard', 'emiCard', 'payCard', 'stockLowCard', 'toolLifeCard', 'hammerServiceCard', 'dieselLowCard', 'workDueCard', 'readingsCard', 'unitSetupCard'];

/** The shown cards, most urgent first. */
export function orderShown(visibleIds) {
    return ORDER.filter((id) => visibleIds.includes(id));
}

let listEl = null;
let homeEl = null;
/** The list of cards (lent to the Notifications page while it is open). */
export const remindersList = () => listEl;
/** Ids of the cards shown now, most urgent first. */
export function shownIds() {
    if (!listEl || isViewer()) return []; // view only: papers, service and stock to do are not theirs
    return orderShown([...listEl.children].filter((c) => c.id && !c.hidden).map((c) => c.id));
}
/** Put the list back where it lives (hidden on Bills) when the page closes. */
export function returnList() {
    if (listEl && homeEl && listEl.parentElement !== homeEl) homeEl.appendChild(listEl);
}

export function initRemindersBox() {
    if (typeof document === 'undefined') return;
    const cards = ORDER.map((id) => document.getElementById(id)).filter(Boolean);
    if (!cards.length) return;
    listEl = el('div', { class: 'rm-list' });
    // #remindersBox stays on Bills (cards were placed there); headerAlerts.js puts the "🔔 N reminders" line in it.
    homeEl = el('div', { class: 'rm-hold', hidden: true });
    const box = el('section', { class: 'rm-box rm-line-box', id: 'remindersBox', 'aria-label': 'Reminders', hidden: true }, [homeEl]);
    const first = document.getElementById('unitSetupCard') || cards[0];
    first.insertAdjacentElement('beforebegin', box);
    for (const c of cards) listEl.appendChild(c);
    homeEl.appendChild(listEl);
    let painting = false;
    function paint() {
        painting = true;
        const ids = orderShown(cards.filter((c) => !c.hidden).map((c) => c.id));
        for (const id of ids) listEl.appendChild(document.getElementById(id));
        painting = false;
        window.dispatchEvent(new CustomEvent('drillrig:reminders-changed')); // 🔔 in the top bar + Bills line (headerAlerts.js)
    }
    const mo = new MutationObserver(() => { if (!painting) paint(); });
    // hidden = shown or not; childList / text = the card's title changed (e.g. a new paper due).
    for (const c of cards) mo.observe(c, { attributes: true, attributeFilter: ['hidden'], childList: true, subtree: true, characterData: true });
    paint();
}
