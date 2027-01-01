// "Finish Kumar's bill" (owner picked A on the canvas, 23 Dec 2026): live data showed 41 of 127 businesses
// without a bill had added a customer and stopped before the feet. When the app opens and a customer waits
// but there is no bill yet, a small popup asks only the feet and casing, once a day. It types into New Bill's
// own boxes (one editor per value) and "See the bill" opens the normal preview, saved and sent as always.
// After "Not now", Home and Bills keep a "Finish Kumar's bill" card.
import { isOwnerOrLocal, can, isViewer } from '../../cloud/access.js';
import { el, btn, input, openSheet } from '../../ui/sheet.js';
import { popupBusy, OPEN_OFF_KEY } from '../reminders/openReminders.js';
import { todayYmd } from '../workers/workersMath.js';
import { notePopup, popupToday } from '../../ui/popupDay.js';
import { bookingsOf } from '../bookings/bookingMath.js';
import { openList } from '../bookings/bookingStore.js';

export const DAY_KEY = 'drillrig_finish_bill_day';
const AWAY_MS = 30 * 60000; // back after this long = opened again
const GIVE_UP_MS = 180000;

/** Whose bill waits: the customer on New Bill, else the last one added. Null once any bill was made. (pure) */
export function waitingCustomer({ history = [], customers = [], state = {}, booked = [] } = {}) {
    if ((history || []).length) return null;
    const onBill = String(state?.custName || '').trim();
    if (onBill) return { name: onBill, village: String(state.custLocation || '').trim(), rec: null };
    const list = (customers || []).filter((c) => c && !c.deleted && String(c.name || '').trim() && !bookingsOf(booked, c).length); // booked: the bore is still to come
    if (!list.length) return null;
    const last = [...list].sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))[0];
    return { name: String(last.name).trim(), village: String(last.village || last.place || '').trim(), rec: last };
}

/** "Finish Kumar's bill"; a long name goes to the line under it. (pure) */
export const billOf = (name) => (String(name).length <= 16 ? `Finish ${name}'s bill` : 'Finish the bill');
/** "Rasipuram. Only the feet are left." (pure) */
export const subOf = (c) => {
    const who = [c.name.length > 16 ? c.name : '', c.village].filter(Boolean).join(', ');
    return `${who ? `${who}. ` : ''}Only the ${c.village ? 'feet' : 'village and the feet'} are left.`;
};

const box = (id) => document.getElementById(id);
function put(id, value) {
    const e = box(id);
    if (!e || e.value === String(value)) return;
    e.value = String(value);
    e.dispatchEvent(new Event('input', { bubbles: true }));
    e.dispatchEvent(new Event('change', { bubbles: true }));
}

export function initFinishBill(app) {
    if (typeof document === 'undefined' || !app) return;
    const mayBill = () => !isViewer() && (isOwnerOrLocal() || can('bills'));
    /** For the cards on Home and Bills: { name, village } or null. */
    app.waitingBill = () => (mayBill() ? waitingCustomer({ history: app.history, customers: app.customers, state: app.state, booked: openList(app) }) : null);

    app.openFinishBill = () => {
        const c = app.waitingBill();
        if (!c) { app.switchTab('tab-bill'); return null; }
        if (c.rec) app.selectCustomerIntoBill(c.rec, c.village);
        const askSite = !c.village;
        // The bore's own casing: 5" for a 4.75" bore, else the first pipe.
        const small = box('pvc5Card') && !box('pvc5Card').hidden;
        const pipeId = small ? 'pvc5Length' : 'pvc7Length';
        const pipeName = small ? '5"' : app.getCasing1ShortName?.() || '7"';
        const sheet = openSheet({
            title: billOf(c.name),
            sub: subOf(c),
            ic: 'file-text',
            onClose: () => window.dispatchEvent(new CustomEvent('drillrig:firstbill-changed'))
        });
        const num = (id, target, label) => {
            const i = input(id, { type: 'number', inputmode: 'numeric', min: '0', max: '2500', placeholder: '0', value: box(target)?.value || '', class: 'fin-in' });
            i.addEventListener('input', () => { put(target, i.value.replace(/\D/g, '').slice(0, 4)); paint(); });
            return el('div', { class: 'fin-f' }, [el('label', { for: id, text: label }), el('div', { class: 'fin-box' }, [i, el('span', { text: 'ft' })])]);
        };
        const site = askSite ? input('finSite', { type: 'text', maxlength: '80', placeholder: 'e.g. Rasipuram', autocomplete: 'off', class: 'fin-in is-text' }) : null;
        site?.addEventListener('input', () => { put('custLocation', site.value); paint(); });
        const total = el('strong');
        const totalRow = el('div', { class: 'fin-total', hidden: true }, [el('span', { text: 'Bill total, with bata' }), total]);
        const go = btn('See the bill', { kind: 'pri', cls: 'fin-go', onclick: () => {
            sheet.close();
            app.switchTab('tab-bill');
            box('openBillPreviewBtn')?.click();
        } });
        const paint = () => {
            const ready = Number(box('totalDepth')?.value) > 0;
            totalRow.hidden = !ready;
            total.textContent = `₹${Math.round(Number(app.lastResult?.grandTotal) || 0).toLocaleString('en-IN')}`;
            go.disabled = !ready || (askSite && !site.value.trim());
        };
        sheet.body.append(...[
            askSite ? el('div', { class: 'fin-f' }, [el('label', { for: 'finSite', text: 'Village / site' }), el('div', { class: 'fin-box' }, [site])]) : null,
            el('div', { class: 'fin-two' }, [num('finDepth', 'totalDepth', 'Depth drilled'), num('finCasing', pipeId, `${pipeName} casing`)]),
            totalRow, go,
            el('button', { type: 'button', class: 'fin-later', text: 'Not now', onclick: () => sheet.close() })
        ].filter(Boolean));
        paint();
        return sheet;
    };

    // ---- on open, once a day; before Today's reminders and What's new, which then wait for another open
    let since = 0;
    let timer = 0;
    let hiddenAt = 0;
    const done = () => { window.__drillrigFinishPending = false; };
    const tick = () => {
        timer = 0;
        if (!app.waitingBill()) return done(); // the bill was made, or the cloud brought bills
        const typing = document.activeElement?.matches?.('input, textarea, select');
        if (popupBusy() || typing) {
            if (Date.now() - since > GIVE_UP_MS) return done();
            timer = setTimeout(tick, 1500);
            return;
        }
        try { localStorage.setItem(DAY_KEY, todayYmd()); } catch { /* ignore */ }
        done();
        window.__drillrigFinishShown = true;
        notePopup();
        app.openFinishBill();
    };
    const arm = () => {
        window.__drillrigFinishShown = false;
        try { if (localStorage.getItem(OPEN_OFF_KEY) === '1' || localStorage.getItem(DAY_KEY) === todayYmd() || popupToday()) return; } catch { return; }
        // Only a customer who was already there when the app opened: never while they are adding one.
        if (timer || !app.waitingBill()) return;
        since = Date.now();
        window.__drillrigFinishPending = true;
        timer = setTimeout(tick, 1600);
    };
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible') hiddenAt = Date.now();
        else if (hiddenAt && Date.now() - hiddenAt > AWAY_MS) arm();
    });
    arm();
}
