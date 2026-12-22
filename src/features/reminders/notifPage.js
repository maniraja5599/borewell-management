// Notifications page (owner 16 Dec 2026: 1-A own page, 3-A Phone alerts inside it, bell B1).
// Opens from the bottom from: 🔔 in the top bar, the "🔔 N reminders" line on Bills, and a tap on a
// DrillRig message on the phone. On top: the 📱 Phone alerts row. Under it: the reminder cards — the
// SAME cards as before (their own buttons, "Later", logic), lent from remindersBox.js while open.
// Opening it = the reminders are seen (🔔 stops shaking, the Bills line goes plain).
import { el, openSheet } from '../../ui/sheet.js';
import { svg3d } from '../../ui/icons3d.js';
import { remindersList, returnList, shownIds } from './remindersBox.js';
import { phoneRow } from './phoneReminders.js';
import { askCards } from '../approvals/approvals.js';
import { needsMyOk, refreshAsks } from '../approvals/approvalStore.js';

let current = null;

export function openNotifications(app) {
    if (current) return current;
    const list = remindersList();
    const phone = el('div', { class: 'nt-phone-wrap' });
    const asks = el('div', { class: 'nt-asks' }); // owner: Needs your OK; staff: what they asked
    const lbl = el('div', { class: 'nt-lbl', text: 'Reminders' });
    const cards = el('div', { class: 'nt-cards' }, list ? [list] : []);
    const empty = el('p', { class: 'nt-empty', text: 'Nothing due. All caught up.' });
    const origSwitch = app.switchTab;
    const off = () => {
        window.removeEventListener('drillrig:reminders-changed', paint);
        window.removeEventListener('drillrig:phone-reminders', paintPhone);
        window.removeEventListener('drillrig:asks-changed', paintAsks);
    };
    let done = false;
    const cleanup = () => {
        if (done) return; done = true;
        returnList(); off(); gone.disconnect();
        if (app.switchTab === goTo) app.switchTab = origSwitch;
        current = null;
    };
    const sheet = openSheet({ title: 'Notifications', ic: 'bell', onClose: cleanup });
    // Taken off the page some other way (not its own close): the cards still go back.
    const overlay = sheet.body.closest('.tt-overlay');
    const gone = new MutationObserver(() => { if (overlay && !overlay.isConnected) cleanup(); });
    gone.observe(document.body, { childList: true });
    const head = sheet.body.closest('.tt-sheet')?.querySelector('.tt-head .tt-tile.is-head');
    if (head) { head.innerHTML = svg3d('bell', 30); head.classList.add('is-3d'); }
    sheet.body.closest('.tt-sheet')?.classList.add('nt-sheet');
    // A card that goes to another screen (Fill, Stock ›, Open ›…): close this page first.
    function goTo(...a) { sheet.close(); return app.switchTab(...a); }
    app.switchTab = goTo;
    function paintPhone() { phone.replaceChildren(...[phoneRow(app, paintPhone)].filter(Boolean)); }
    function paint() {
        const n = shownIds().length;
        const ok = needsMyOk().length;
        sheet.setSub([ok ? `${ok} need${ok === 1 ? 's' : ''} your OK` : '', n ? `${n} reminder${n === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ') || 'Nothing due');
        lbl.hidden = !n; cards.hidden = !n; empty.hidden = Boolean(n || asks.childElementCount);
    }
    function paintAsks() { asks.replaceChildren(...askCards(app)); paint(); }
    sheet.body.replaceChildren(asks, phone, lbl, cards, empty);
    paintPhone(); paintAsks();
    window.addEventListener('drillrig:asks-changed', paintAsks);
    refreshAsks(3000);
    window.addEventListener('drillrig:reminders-changed', paint);
    window.addEventListener('drillrig:phone-reminders', paintPhone);
    app.markRemindersSeen?.();
    current = sheet;
    return sheet;
}

export function initNotifPage(app) {
    if (typeof document === 'undefined' || !app) return;
    app.openNotifications = () => openNotifications(app);
}
