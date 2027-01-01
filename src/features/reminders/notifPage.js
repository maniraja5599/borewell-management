// Notifications page (owner 16 Dec 2026: 1-A own page; new look 24 Dec 2026, canvas A "one page").
// Opens from the bottom from: 🔔 in the top bar, the "N reminders" line on Bills, and a tap on a
// DrillRig message on the phone. Top to bottom: Needs your OK · To do (the reminder cards as rows,
// reminderRows.js) · Today (new bills and payments, todayList.js) · Phone alerts (on top while off).
// Opening it = the reminders are seen (🔔 stops shaking, the Bills line goes plain).
import { el, openSheet } from '../../ui/sheet.js';
import { svg3d } from '../../ui/icons3d.js';
import { paintIcons } from '../../ui/icon.js';
import { ORDER, shownIds } from './remindersBox.js';
import { reminderCards } from './headerAlerts.js';
import { cardRow, rowBox, rowEl, tapCard } from './reminderRows.js';
import { todayNow, loadToday } from './todayList.js';
import { CARD_KIND, phoneRow, phoneAlertsOn } from './phoneReminders.js';
import { askCards, openAlertBill } from '../approvals/approvals.js';
import { needsMyOk, refreshAsks } from '../approvals/approvalStore.js';
import { staffAppCards } from '../workers/staffApp.js';
import { refreshStaffApp, staffWaiting } from '../workers/staffAppStore.js';
import { ticketNews, openTicketNews } from '../support/support.js';
import { freshNews } from '../help/helpGuide.js';

const SHORT = 5; // rows of Today before "Show all"
let current = null;

export function openNotifications(app, { card = '' } = {}) {
    if (current) { current.tapKind(card); return current; }
    const part = (cls) => el('div', { class: `nt-part ${cls}` });
    const phoneTop = part('nt-phone-wrap');
    const asks = part('nt-asks'); // owner: Needs your OK; staff: what they asked
    const todo = part('nt-todo');
    const today = part('nt-today');
    const news = part('nt-news'); // "New in DrillRig" after an update (no popup, owner 1 Jan 2027)
    const phoneEnd = part('nt-phone-wrap');
    const empty = el('div', { class: 'nt-empty' }, [el('p', { text: 'Nothing due. All caught up.' })]);
    const fresh = new Set(reminderCards().filter((c) => c.fresh).map((c) => c.id)); // new since the last look: a red dot while this page is open
    let all = false;
    const origSwitch = app.switchTab;
    const LISTEN = [['drillrig:reminders-changed', paintTodo], ['drillrig:phone-reminders', paintPhone], ['drillrig:asks-changed', paintAsks], ['drillrig:staff-app-changed', paintAsks], ['drillrig:attendance-changed', paintAsks], ['drillrig:ticket-news', paintToday]];
    let done = false;
    const cleanup = () => {
        if (done) return; done = true;
        for (const [ev, fn] of LISTEN) window.removeEventListener(ev, fn);
        gone.disconnect();
        if (app.switchTab === goTo) app.switchTab = origSwitch;
        current = null;
    };
    const sheet = openSheet({ title: 'Notifications', ic: 'bell', onClose: cleanup });
    // Taken off the page some other way (not its own close).
    const overlay = sheet.body.closest('.tt-overlay');
    const gone = new MutationObserver(() => { if (overlay && !overlay.isConnected) cleanup(); });
    gone.observe(document.body, { childList: true });
    const head = sheet.body.closest('.tt-sheet')?.querySelector('.tt-head .tt-tile.is-head');
    if (head) { head.innerHTML = svg3d('bell', 30); head.classList.add('is-3d'); }
    sheet.body.closest('.tt-sheet')?.classList.add('nt-sheet');
    // A row that goes to another screen (Fill, Stock ›, Open ›…): close this page first.
    function goTo(...a) { sheet.close(); return app.switchTab(...a); }
    app.switchTab = goTo;

    const lbl = (text, n = '') => el('div', { class: 'nt-lbl' }, [el('span', { text }), n ? el('b', { text: String(n) }) : null]);
    function paintSub() {
        const n = shownIds().length;
        const ok = needsMyOk().length + staffWaiting().length;
        sheet.setSub([ok ? `${ok} need${ok === 1 ? 's' : ''} your OK` : '', n ? `${n} to do` : ''].filter(Boolean).join(', ') || 'Nothing due');
        empty.hidden = Boolean(n || asks.childElementCount || today.childElementCount);
    }
    function paintPhone() {
        const row = phoneRow(app, paintPhone);
        const on = phoneAlertsOn();
        phoneTop.replaceChildren(...(row && !on ? [row] : []));
        phoneEnd.replaceChildren(...(row && on ? [row] : []));
        paintIcons();
    }
    function paintTodo() {
        const cards = shownIds().map((id) => document.getElementById(id)).filter(Boolean);
        todo.replaceChildren(...(cards.length ? [lbl('To do', cards.length), rowBox(cards.map((c) => cardRow({ el: c, fresh: fresh.has(c.id) })))] : []));
        paintSub();
    }
    function paintToday() {
        const got = todayNow(app);
        const list = got?.rows || [];
        const rows = (all ? list : list.slice(0, SHORT)).map((r) => rowEl(r, r.id ? () => { sheet.close(); openAlertBill(app, r.id); } : null));
        const n = ticketNews();
        if (n) rows.unshift(rowEl({ art: 'headphones', title: 'DrillRig answered you', sub: n > 1 ? `${n} answers. Tap to read.` : 'Tap to read the answer', chip: 'New', tone: 'green' }, () => { sheet.close(); openTicketNews(); }));
        const more = !all && list.length > SHORT ? el('button', { type: 'button', class: 'nr-more', text: `Show all (${list.length})`, onclick: () => { all = true; paintToday(); } }) : null;
        today.replaceChildren(...(rows.length ? [lbl(list.length ? got.label : 'Today'), rowBox([...rows, more].filter(Boolean))] : []));
        paintSub();
    }
    function paintNews() {
        const n = freshNews(app);
        news.replaceChildren(...(n ? [rowBox([rowEl({ art: 'sparkles', title: 'New in DrillRig', sub: n.headline, chip: 'New', tone: 'green' }, () => { n.open(); paintNews(); })])] : []));
    }
    function paintAsks() { asks.replaceChildren(...askCards(app), ...staffAppCards(app)); paintSub(); }

    sheet.body.replaceChildren(asks, phoneTop, todo, today, empty, news, phoneEnd);
    paintPhone(); paintAsks(); paintTodo(); paintToday(); paintNews();
    for (const [ev, fn] of LISTEN) window.addEventListener(ev, fn);
    refreshAsks(3000);
    refreshStaffApp(3000);
    loadToday().then(() => { if (!done) paintToday(); }).catch(() => { /* no signal: the page is fine without it */ });
    app.markRemindersSeen?.();
    // A message about one kind of thing (phone message "Insurance ends in 3 days"): its row is tapped for you.
    sheet.tapKind = (kind) => {
        if (!kind) return;
        // Bits and hammers go to the server as "stock" (phoneReminders.js). Two cards of one kind: the list shows both, no guess.
        const fits = () => ORDER.filter((x) => (CARD_KIND[x] === kind || (kind === 'stock' && ['bits', 'hammers'].includes(CARD_KIND[x]))) && shownIds().includes(x));
        // The app may have been closed: its cards come a little after the page. Wait for them, but not over another popup.
        const till = Date.now() + 6000;
        const look = () => {
            if (done || [...document.querySelectorAll('.tt-overlay')].pop() !== overlay) return;
            const ids = fits();
            if (ids.length === 1) tapCard(document.getElementById(ids[0])); else if (!ids.length && Date.now() < till) setTimeout(look, 400);
        };
        setTimeout(look, 150);
    };
    sheet.tapKind(card);
    current = sheet;
    return sheet;
}

export function initNotifPage(app) {
    if (typeof document === 'undefined' || !app) return;
    app.openNotifications = (o) => openNotifications(app, o);
}
