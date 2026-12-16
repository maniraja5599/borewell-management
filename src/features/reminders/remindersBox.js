// 1d Reminders (owner picked A on canvas, 12 Dec 2026): the reminder cards on Bills — papers,
// service, EMI, pay, low stock, readings, set-up — sit in ONE box at the top, most urgent first.
// The top 3 show; the rest wait behind "Show N more". No card to show = the box is hidden.
// Each card keeps its own logic, buttons and "Later" (this only moves and counts them).
import { el } from '../../ui/sheet.js';

export const ORDER = ['storageCard', 'paperDueCard', 'serviceDueCard', 'emiCard', 'payCard', 'stockLowCard', 'toolLifeCard', 'dieselLowCard', 'workDueCard', 'readingsCard', 'unitSetupCard'];
export const TOP = 3;

/** Which of the shown cards stay visible: { shown, extra } given visible ids and "expanded". */
export function splitShown(visibleIds, expanded) {
    const ids = ORDER.filter((id) => visibleIds.includes(id));
    return { all: ids, shown: expanded ? ids : ids.slice(0, TOP), extra: Math.max(0, ids.length - TOP) };
}

export function initRemindersBox() {
    if (typeof document === 'undefined') return;
    const cards = ORDER.map((id) => document.getElementById(id)).filter(Boolean);
    if (!cards.length) return;
    let expanded = false;
    const count = el('span', { class: 'rm-count' });
    const more = el('button', { type: 'button', class: 'rm-more', onclick: () => { expanded = !expanded; paint(); } });
    const list = el('div', { class: 'rm-list' });
    const box = el('section', { class: 'rm-box', id: 'remindersBox', 'aria-label': 'Reminders', hidden: true }, [
        el('div', { class: 'rm-head' }, [el('span', { class: 'rm-bell', 'aria-hidden': 'true', text: '🔔' }), el('strong', { text: 'Reminders' }), count,
            // The header button turns into 🔔 while something is new, so Dashboard stays one tap away here.
            el('a', { class: 'rm-dash', id: 'remindersDashLink', href: 'dashboard.html', text: '▦ Dashboard' })]),
        list,
        more
    ]);
    // The box goes where the first card was (top of Bills).
    const first = document.getElementById('unitSetupCard') || cards[0];
    first.insertAdjacentElement('beforebegin', box);
    for (const c of cards) list.appendChild(c);
    let painting = false;
    function paint() {
        painting = true;
        // Each card sets its own "hidden"; folding only adds a class, so the two never fight.
        const { all, shown, extra } = splitShown(cards.filter((c) => !c.hidden).map((c) => c.id), expanded);
        for (const c of cards) c.classList.toggle('rm-folded', all.includes(c.id) && !shown.includes(c.id));
        for (const id of all) list.appendChild(document.getElementById(id));
        box.hidden = !all.length;
        count.textContent = String(all.length);
        more.hidden = !extra;
        more.textContent = expanded ? 'Show less' : `Show ${extra} more ›`;
        painting = false;
        window.dispatchEvent(new CustomEvent('drillrig:reminders-changed')); // 🔔 on the Dashboard button (headerAlerts.js)
    }
    const mo = new MutationObserver(() => { if (!painting) paint(); });
    // hidden = shown or not; childList / text = the card's title changed (e.g. a new paper due).
    for (const c of cards) mo.observe(c, { attributes: true, attributeFilter: ['hidden'], childList: true, subtree: true, characterData: true });
    paint();
}
