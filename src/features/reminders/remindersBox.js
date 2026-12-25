// Reminders (16 Dec 2026, owner 1-A / 2-C / 3-A + bell B1): the reminder cards (storage, papers,
// service, EMI, pay, low stock, bits, diesel, work details, readings, set-up) no longer sit in a box on
// Bills. They live in ONE list out of sight, most urgent first. The Notifications page and "Today's
// reminders" show each one as a row (reminderRows.js, 24 Dec 2026); a tap presses the card's own button,
// so each card keeps its own logic and "Later": this only orders and counts them.
import { el } from '../../ui/sheet.js';
import { isViewer } from '../../cloud/access.js';

export const ORDER = ['storageCard', 'paperDueCard', 'serviceDueCard', 'emiCard', 'payCard', 'stockLowCard', 'toolLifeCard', 'hammerLifeCard', 'hammerServiceCard', 'dieselLowCard', 'attendCard', 'workDueCard', 'readingsCard', 'upiFixCard', 'unitSetupCard'];

/** The shown cards, most urgent first. */
export function orderShown(visibleIds) {
    return ORDER.filter((id) => visibleIds.includes(id));
}

let listEl = null;
/** Ids of the cards shown now, most urgent first. */
export function shownIds() {
    if (!listEl || isViewer()) return []; // view only: papers, service and stock to do are not theirs
    return orderShown([...listEl.children].filter((c) => c.id && !c.hidden).map((c) => c.id));
}

export function initRemindersBox() {
    if (typeof document === 'undefined') return;
    const cards = ORDER.map((id) => document.getElementById(id)).filter(Boolean);
    if (!cards.length) return;
    listEl = el('div', { class: 'rm-list' });
    // #remindersBox stays on Bills (cards were placed there); headerAlerts.js puts the "🔔 N reminders" line in it.
    const homeEl = el('div', { class: 'rm-hold', hidden: true });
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
