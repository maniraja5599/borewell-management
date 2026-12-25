// From a booking to its bill (canvas boards 18F, 18G). The bill takes the customer or agent, rig, work, size and every advance
// with its own day, so nothing is typed twice and no advance is missed (owner, 25 Dec 2026).
//   app.state.bookingId   the booking the bill being typed comes from (kept with the half typed bill)
//   linkBooking()         called by HistoryMixin just before a bill is saved
// The advances stay in the booking until the bill is saved. A quotation takes no money: it moves when the Final Bill is made.
import { el, openSheet } from '../../ui/sheet.js';
import { paintIcons } from '../../ui/icon.js';
import { getCurrentRig, setCurrentRig, visibleRigs } from '../../cloud/access.js';
import { noNameCustomer } from '../agents/agentMath.js';
import { findAgent } from '../agents/agentStore.js';
import { todayYmd } from '../workers/workersMath.js';
import { advanceOf, bookingsOf, dayText, isBilled, isOpen, jobText, nameOf, payText, paysOf, shortDay, titleOf, wayOf } from './bookingMath.js';
import { canBook, findBooking, hasBillFor, meNow, putBooking, readBookings } from './bookingStore.js';
import { art, card, inr, rigName, wide } from './bookingKit.js';

const $ = (id) => document.getElementById(id);
const setBox = (id, v) => { const b = $(id); if (!b) return; b.value = v; b.dispatchEvent(new Event('input', { bubbles: true })); b.dispatchEvent(new Event('change', { bubbles: true })); };
/** A saved quotation made from a booking that has no bill yet: its Advance box shows the booking's money too. */
const quoteOf = (app, item) => {
    const b = item?.bookingId && item.snapshot?.docType !== 'INVOICE' ? findBooking(item.bookingId) : null;
    return b && !isBilled(b, hasBillFor(app)) ? b : null;
};
const loadedBill = (app) => (app.loadedHistoryBillId ? (app.history || []).find((h) => String(h.id) === String(app.loadedHistoryBillId)) || null : null);
const nowOn = (app) => (app.state?.bookingId && !app.loadedHistoryBillId ? findBooking(app.state.bookingId) : null);

/** A bill is half typed: never cleared without asking. go() runs at once when nothing is typed. */
export function overHalfBill(app, go) {
    if (app.loadedHistoryBillId || !app.isBillFormInProgress?.()) { go(); return; }
    const who = String(app.state?.custName || '').trim();
    const sheet = openSheet({ title: 'A bill is half typed', sub: who ? `For ${who}` : 'Not saved yet', ic: 'file-text' });
    sheet.body.classList.add('bk');
    sheet.body.replaceChildren(
        el('p', { class: 'bk-say', text: 'Save that bill first, or clear it and go on.' }),
        wide('Go to that bill', () => { sheet.close(); app.switchTab('tab-bill'); }, { cls: 'is-pri is-stay' }),
        wide('Clear it and go on', () => { sheet.close(); go(); }, { cls: 'is-red-t', id: 'bkClearHalf' })
    );
}

/** "Make the bill" on a booking. */
export function billBooking(app, id, onGo = () => {}) {
    const b = findBooking(id);
    if (!b || !canBook()) return;
    const start = () => {
        onGo();
        if (b.rigId && getCurrentRig()?.id !== b.rigId && visibleRigs().some((r) => r.id === b.rigId)) setCurrentRig(b.rigId);
        app.startNewBill({ fresh: true, quiet: true });
        app.state.bookingId = b.id; // before the customer goes in: no question about this booking then
        fill(app, b);
    };
    if (app.state?.bookingId === id && !app.loadedHistoryBillId) { onGo(); app.switchTab('tab-bill'); return; } // already being typed
    overHalfBill(app, start);
}

/** The customer of the booking: from the book, else added to it now, as "Add" on New Bill does. */
function customerOf(app, b) {
    const rec = (b.customerId && (app.customers || []).find((c) => c?.id === b.customerId && !c.deleted)) || null;
    if (rec) return rec;
    const made = app.upsertCustomerRecord?.({ name: b.name, phone: b.phone, village: b.village, matchByName: !b.phone });
    return made || { name: b.name, phone: b.phone, village: b.village };
}
function fill(app, b) {
    const agent = b.agent && (findAgent(b.agent.id) || b.agent);
    if (agent) app.useBillAgent?.(agent, { quiet: true }); // without a name the bill goes in the agent's name by itself
    if (b.name) app.selectCustomerIntoBill(customerOf(app, b), b.village);
    else if (b.village) setBox('custLocation', b.village);
    document.querySelector(`#drillingTypeToggle .mini-seg-btn[data-type="${b.job === 'rebore' ? 'repair' : 'new'}"]`)?.click();
    app.setBoreSize?.(b.dia);
    putAdvance(app, b);
    paint(app);
    app.persistCurrentSession?.();
}
function putAdvance(app, b) {
    const pays = paysOf(b);
    if (!pays.length) return;
    const by = $('advancePaidBy');
    if (by) by.value = pays.every((p) => wayOf(p) === wayOf(pays[0])) ? wayOf(pays[0]) : 'cash';
    setBox('advancePaidAmount', String(advanceOf(b)));
    app.updateAdvanceFieldLock(null);
    app.calculateAndRender();
}
/** Take a booking into the bill already being typed: what is typed stays, only the advances and empty boxes come. */
function takeIn(app, b) {
    app.state.bookingId = b.id;
    if (b.village && !String($('custLocation')?.value || '').trim()) setBox('custLocation', b.village);
    if (!app.hasBillFiguresTyped?.()) {
        document.querySelector(`#drillingTypeToggle .mini-seg-btn[data-type="${b.job === 'rebore' ? 'repair' : 'new'}"]`)?.click();
        app.setBoreSize?.(b.dia);
    }
    putAdvance(app, b);
    paint(app);
    app.persistCurrentSession?.();
}
/** "Not this booking": the bill stays, the advances go back to the booking. */
function dropBooking(app) {
    const b = nowOn(app);
    const id = app.state?.bookingId;
    delete app.state.bookingId;
    app.state.notBookings = [...new Set([...(app.state.notBookings || []), id])];
    app.updateAdvanceFieldLock(null);
    if (b && paysOf(b).length) setBox('advancePaidAmount', '');
    app.calculateAndRender();
    paint(app);
    app.persistCurrentSession?.();
}

// ------------------------------------------------------------------ on save
/**
 * item = the bill about to be saved (new, or an old one being changed). Puts the booking's advances into it, each with its
 * own day, way and person, and marks the booking as billed. Returns a function to run once the bill is saved.
 */
export function linkBooking(app, item, isNew) {
    const id = isNew ? app.state?.bookingId : item.bookingId;
    if (!id) return () => {};
    const b = findBooking(id);
    const has = hasBillFor(app);
    const box = b && paysOf(b).length > 0 && advanceBoxIsBooking;
    if (!b) { delete item.bookingId; return () => { delete app.state?.bookingId; }; }
    const others = (item.payments || []).filter((p) => !(box && String(p.id).startsWith(`adv_${item.id}`))); // the box showed the booking's own money
    if (isBilled(b, has) && String(b.billId) !== String(item.id)) { // another phone made the bill meanwhile: its money is there
        item.payments = others;
        delete item.bookingId;
        return () => { delete app.state?.bookingId; app.showToast?.(`The booking of ${nameOf(b)} already has a bill. Its advance is in that bill.`); };
    }
    item.bookingId = b.id;
    if (item.snapshot?.docType !== 'INVOICE') { item.payments = others; return () => {}; }
    if (String(b.billId) === String(item.id)) return () => {}; // already in this bill
    const have = new Set(others.map((p) => p.id));
    item.payments = [...paysOf(b).filter((p) => !have.has(p.id)).map((p) => ({ ...p, isAdvance: true })), ...others];
    return () => {
        const cur = findBooking(b.id);
        if (cur) putBooking(app, { ...cur, billId: item.id, billedAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
        paint(app);
    };
}
let advanceBoxIsBooking = false; // the Advance box shows (and is locked to) the booking's money

// ------------------------------------------------------------------ on New Bill
let host = null;
function paint(app) {
    if (!host) return;
    const b = nowOn(app);
    host.hidden = !b;
    if (!b) { host.replaceChildren(); return; }
    const pays = paysOf(b);
    host.replaceChildren(...[
        el('div', { class: 'bk-from' }, [art('booking', 36), el('span', { class: 'bk-row-tx' }, [
            el('strong', { text: b.date ? `From the booking of ${shortDay(b.date)}` : 'From a booking' }),
            el('small', { text: b.feet ? `About ${b.feet.toLocaleString('en-IN')} ft was told. Type the feet drilled.` : 'Name, village, rig, size and advance' })
        ]), el('button', { type: 'button', class: 'bk-link', id: 'bkDrop', text: 'Not this', 'aria-label': 'This bill is not from this booking', onclick: () => dropBooking(app) })]),
        ...(pays.length ? [el('div', { class: 'bk-from-pays' }, [...pays.map((p) => el('div', {}, [el('span', { text: payText(p, meNow().id) }), el('strong', { text: `− ${inr(p.amount)}` })])),
            el('small', { text: 'Advance from the booking. Each one keeps its own day.' })])] : [])
    ]);
    paintIcons();
}

/** 18G: the same mobile, customer or name has a booking, or an advance kept from a cancelled one. */
function guard(app, cust) {
    if (!canBook() || app.loadedHistoryBillId || app.state?.bookingId || !cust) return;
    const noName = app.state?.agentBooking?.noName ? noNameCustomer(app.state.agentBooking.agentName) : '';
    const not = new Set(app.state?.notBookings || []);
    const list = bookingsOf(readBookings(), { phone: cust.phone, customerId: cust.id, name: cust.name, village: noName ? '' : $('custLocation')?.value || cust.village }, hasBillFor(app)).filter((b) => !not.has(b.id));
    if (!list.length || document.querySelector('.bk-guard')) return;
    const who = nameOf(list[0]);
    const no = () => { app.state.notBookings = [...not, ...list.map((b) => b.id)]; app.persistCurrentSession?.(); sheet.close(); };
    const use = (b) => { sheet.close(); takeIn(app, b); };
    const sheet = openSheet({ title: `${who.length > 18 ? 'This customer' : who} has a booking`, sub: 'Take its advance into this bill?', ic: 'hand-coins' });
    sheet.body.classList.add('bk', 'bk-guard');
    const lines = (b) => {
        const kept = b.status === 'cancelled';
        const pays = paysOf(b);
        return [
            el('span', { class: 'bk-gl' }, [art('booking', 34), el('span', { class: 'bk-row-tx' }, [el('strong', { text: kept ? 'Kept from a cancelled booking' : [b.date ? dayText(b.date, todayYmd()) : 'No date yet', b.village].filter(Boolean).join(', ') }), el('small', { text: [rigName(b.rigId), jobText(b), b.feet ? `about ${b.feet.toLocaleString('en-IN')} ft` : ''].filter(Boolean).join(', ') })])]),
            pays.length ? el('span', { class: 'bk-gl' }, [art('hand-coins', 34), el('span', { class: 'bk-row-tx' }, [el('strong', { text: `Advance ${inr(advanceOf(b))}` }), el('small', { text: pays.slice(0, 3).map((p) => (pays.length > 1 ? `${inr(p.amount)}, ` : '') + payText(p, meNow().id)).join('\n') })])]) : null
        ].filter(Boolean);
    };
    sheet.body.replaceChildren(...(list.length === 1
        ? [card(lines(list[0]), 'is-list'), wide('Use this booking', () => use(list[0]), { cls: 'is-pri', id: 'bkUse' })]
        : list.slice(0, 6).map((b) => el('button', { type: 'button', class: 'bk-card is-list is-tap', 'aria-label': `Use the booking: ${titleOf(b)}`, onclick: () => use(b) }, lines(b)))),
    wide('No, this is another bore', no, { id: 'bkUseNo' }));
    paintIcons();
}

export function initBookingBill(app) {
    const first = $('agentBookingCard') || $('customerCard');
    if (!first || host) return;
    host = el('div', { class: 'ui-card bk bk-frombox', id: 'fromBookingCard', hidden: true });
    first.before(host);
    const wrap = (name, after) => {
        const orig = app[name]?.bind(app);
        if (!orig) return;
        app[name] = (...args) => { const r = orig(...args); try { after(...args); } catch (e) { console.warn('[bookingBill]', e); } return r; };
    };
    const forget = () => { if (!app.state) return; delete app.state.bookingId; delete app.state.notBookings; advanceBoxIsBooking = false; paint(app); };
    wrap('exitSavedBillMode', (reset = true) => { if (reset !== false) { forget(); app.updateAdvanceFieldLock(null); } });
    wrap('loadBillFromHistory', () => { forget(); const item = loadedBill(app); if (quoteOf(app, item)) app.updateAdvanceFieldLock(item); });
    // The Advance box shows the booking's money and is changed there, never in two places.
    wrap('updateAdvanceFieldLock', (item = null) => {
        const hint = $('advanceLockedHint');
        const b = item ? quoteOf(app, item) : nowOn(app);
        const locked = Boolean(b && paysOf(b).length);
        advanceBoxIsBooking = locked;
        if (hint) { if (locked) hint.dataset.booking = b.id; else delete hint.dataset.booking; }
        const go = hint?.querySelector('strong');
        if (go) go.textContent = locked ? 'Booking ›' : 'Payments ›';
        if (!locked) return;
        const box = $('advancePaidAmount');
        if (box) { box.readOnly = true; box.classList.add('is-locked'); }
        if (item && box && Number(box.value || 0) !== advanceOf(b)) setBox('advancePaidAmount', String(advanceOf(b)));
        if (hint) { hint.hidden = false; const t = hint.querySelector('span'); if (t) t.textContent = 'From the booking.'; }
    });
    $('advanceLockedHint')?.addEventListener('click', (e) => { if (e.currentTarget.dataset.booking) app.openAdvance?.(e.currentTarget.dataset.booking); });
    wrap('selectCustomerIntoBill', (cust) => setTimeout(() => { try { guard(app, cust); } catch (e) { console.warn('[bookingBill]', e); } }, 150));
    // An advance added or changed on the booking while the bill is half typed (here or on another phone).
    const fresh = () => {
        const quote = quoteOf(app, loadedBill(app));
        if (quote) { if (!paysOf(quote).length) setBox('advancePaidAmount', ''); app.updateAdvanceFieldLock(loadedBill(app)); return; }
        const b = nowOn(app);
        if (app.state?.bookingId && !app.loadedHistoryBillId && b && !isOpen(b, hasBillFor(app)) && !(b.status === 'cancelled' && b.cancel?.money === 'keep' && !b.keptTo)) { dropBooking(app); return; }
        if (b && advanceBoxIsBooking && !paysOf(b).length) { setBox('advancePaidAmount', ''); app.updateAdvanceFieldLock(null); } else if (b && Number($('advancePaidAmount')?.value || 0) !== advanceOf(b) && paysOf(b).length) putAdvance(app, b);
        paint(app);
    };
    window.addEventListener('drillrig:bookings-changed', fresh);
    if (app.state?.bookingId) { app.updateAdvanceFieldLock(null); paint(app); } // the half typed bill of last time
}
