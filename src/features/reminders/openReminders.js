// "Today's reminders" popup when the app opens (owner, 18 Dec 2026: 1-A small popup, 2-B every
// reminder, 3-A once a day, 4-A one popup at a
// time: it waits for splash / sign-in / setup / welcome / any open popup). Since 1 Jan 2027 one popup a day in all (ui/popupDay.js).
// Its rows are the same as on the Notifications page (reminderRows.js, 24 Dec 2026): a tap opens that
// page and does what a tap on the row does there.
import { el, openSheet } from '../../ui/sheet.js';
import { svg3d } from '../../ui/icons3d.js';
import { anyPopupOpen } from '../../ui/scrollLock.js';
import { reminderCards } from './headerAlerts.js';
import { cardRow, rowBox } from './reminderRows.js';
import { todayYmd } from '../workers/workersMath.js';
import { leaveToday, notePopup, popupToday } from '../../ui/popupDay.js';

export const OPEN_KEY = 'drillrig_open_reminders';
export const MAX_ROWS = 4;
export const OPEN_OFF_KEY = 'drillrig_open_reminders_off'; // tests only (like drillrig_signin_gate_skip)
const OPEN_WINDOW_MS = 30000; // reminders that show up this long after opening still count as "on open"
const GIVE_UP_MS = 180000; // waiting behind other popups at most this long

/** Show the popup now? Something due, and not yet today. A reminder that comes later the same day is on the bell. (pure) */
export function shouldOpen({ sigs, seen, today }) {
    if (!sigs?.length) return false;
    return !seen || seen.day !== today;
}

/** "6 reminders · 1 new · 1 urgent" (pure) */
export function subLine(cards) {
    const n = cards.length;
    const fresh = cards.filter((c) => c.fresh).length;
    const urgent = cards.filter((c) => c.urgent).length;
    return [`${n} reminder${n === 1 ? '' : 's'}`, fresh ? `${fresh} new` : '', urgent ? `${urgent} urgent` : ''].filter(Boolean).join(', ');
}

const readSeen = () => { try { return JSON.parse(localStorage.getItem(OPEN_KEY) || 'null'); } catch { return null; } };
const writeSeen = (v) => { try { localStorage.setItem(OPEN_KEY, JSON.stringify(v)); } catch { /* ignore */ } };

/** Another screen is in front (or the app is still starting): wait. */
export function popupBusy() {
    return !!document.querySelector('#appSplashScreen:not(.fade-out)') || !!window.__drillrigSetupBusy
        || document.documentElement.classList.contains('signin-gate-open')
        || anyPopupOpen()
        || [...document.querySelectorAll('.signin-gate, [role="dialog"][aria-modal="true"]')]
            .some((d) => d.getClientRects().length > 0 && getComputedStyle(d).visibility !== 'hidden');
}

export function showOpenReminders(app, cards) {
    const sheet = openSheet({ title: "Today's reminders", sub: subLine(cards), ic: 'bell', onClose: () => { window.__drillrigRemindersOpen = false; } });
    window.__drillrigRemindersOpen = true;
    const box = sheet.body.closest('.tt-sheet');
    box?.classList.add('or-sheet');
    const head = box?.querySelector('.tt-head .tt-tile.is-head');
    if (head) { head.innerHTML = svg3d('bell', 30); head.classList.add('is-3d'); }
    const rows = cards.slice(0, MAX_ROWS).map((c) => cardRow(c, () => { sheet.close(); app.openNotifications?.(); }));
    const more = cards.length - rows.length;
    const openAll = () => { sheet.close(); app.openNotifications?.(); };
    sheet.body.replaceChildren(
        rowBox(rows, 'or-rows'),
        ...(more > 0 ? [el('button', { type: 'button', class: 'or-more', text: `+ ${more} more in Notifications`, onclick: openAll })] : []),
        el('div', { class: 'or-acts' }, [
            el('button', { type: 'button', class: 'tt-btn or-later', text: 'Later', onclick: () => sheet.close() }),
            el('button', { type: 'button', class: 'tt-btn is-pri or-all', text: `Open all (${cards.length})`, onclick: openAll })
        ]),
        el('p', { class: 'or-note', text: 'Shows once a day. All of them are on the bell.' })
    );
    return sheet;
}

export function initOpenReminders(app) {
    if (typeof document === 'undefined' || !app) return;
    let until = 0; // open window
    let since = 0; // first try of this open
    let timer = 0;
    const done = () => { window.__drillrigRemindersPending = false; };
    const tryShow = () => {
        timer = 0;
        if (window.__drillrigRemindersOpen) return done();
        try { if (localStorage.getItem(OPEN_OFF_KEY) === '1') return done(); } catch { /* ignore */ }
        const cards = reminderCards();
        const today = todayYmd();
        const want = shouldOpen({ sigs: cards.map((c) => c.sig), seen: readSeen(), today });
        if (!want || popupToday() || leaveToday(readSeen()?.day, today)) return done();
        if (window.__drillrigFinishShown) return done(); // a new user: one popup per open (finishBill.js)
        if (popupBusy() || window.__drillrigFinishPending) {
            // wait our turn (Install and the Play Store app wait for us: __drillrigRemindersPending)
            if (Date.now() - since > GIVE_UP_MS) return done();
            window.__drillrigRemindersPending = true;
            timer = setTimeout(tryShow, 1500);
            return;
        }
        writeSeen({ day: today, sigs: cards.map((c) => c.sig) });
        notePopup();
        done();
        showOpenReminders(app, cards);
    };
    const later = (ms) => { if (!timer) timer = setTimeout(tryShow, ms); };
    const arm = () => { since = Date.now(); until = since + OPEN_WINDOW_MS; window.__drillrigRemindersPending = true; later(2000); };
    // Cards found a little after opening (phone storage, cloud sync) still count as "on open".
    window.addEventListener('drillrig:reminders-changed', () => { if (Date.now() < until) later(600); });
    // Back to the app after a while (a phone keeps the app open for days): a new day opens it again.
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') arm(); });
    arm();
}
