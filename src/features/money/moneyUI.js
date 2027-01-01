// Where Profit & Loss is seen (owner only): the Menu tile, this month as the last row of the totals card on Bills, a line
// under a bill just saved and a row in the popup of a saved bill. The pages: pnlUI.js. It took the place of the old Money
// page (owner, 31 Dec 2026: "one place for profit"), so app.openMoney opens it.
// The learning runs a moment after the app is up, never while it starts (a big business has thousands of bills).
import { onAccessChange } from '../../cloud/access.js';
import { billRigId } from '../team/rigFilter.js';
import { el } from '../../ui/sheet.js';
import { svg3d } from '../../ui/icons3d.js';
import { readCash } from '../cash/cashUI.js';
import { readTools } from '../tools/toolsUI.js';
import { isAgent } from '../hire/hireStore.js';
import { agentMonth } from '../hire/hireMath.js';
import { advanceMoney } from '../bookings/bookingStore.js';
import { thisMonth, monthShort, inr } from './moneyMath.js';
import { about } from './pnlMath.js';
import { boreSpeed, hoursDoubt } from '../work/workMath.js';
import { takesWork } from '../work/workPage.js';
import { FEATURES } from '../../config/features.js';
import { bookOf, bookReady } from './pnlStore.js';
import { canSeePnl, monthPnl, openBore, openPnl } from './pnlUI.js';

export const canSeeMoney = canSeePnl;
export const openMoney = (app, o) => openPnl(app, o);

const later = (fn) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 4000 }) : setTimeout(fn, 1200));
let waiting = null;
/** The book when it is there; else null, and it is made in a quiet moment: then 'drillrig:pnl' is told. */
function quietBook(app) {
    if (bookReady(app)) return bookOf(app);
    waiting ||= later(() => { waiting = null; try { bookOf(app); } catch (e) { console.warn('[pnl]', e); return; } window.dispatchEvent(new CustomEvent('drillrig:pnl')); });
    return null;
}

/** Menu tile: the words under "Profit & Loss", or null when this person must not see money. */
export function moneyTileSub(app) {
    if (!canSeePnl()) return null;
    if (!quietBook(app)) return 'What every bore earned';
    const x = monthPnl(app);
    return x.billed || x.fixed ? `${monthShort(thisMonth())}: ${x.profit < 0 ? 'loss' : 'profit'} about ${inr(Math.abs(about(x.profit)))}` : 'What every bore earned';
}

/** About how much a bore earned, as one line; the button opens the whole of it. */
function boreLine(app, bill, { saved = false, id, sub = 'See how. Only you see this', big = false } = {}) {
    if (!canSeePnl() || isAgent(app) || !bill) return null;
    let l = null;
    try { l = bookOf(app).lines.get(bill.id); } catch (e) { console.warn('[pnl]', e); }
    if (!l) return null;
    // Work details, Saved (owner's pick A, 1 Jan 2027): the first thing seen, in big
    if (big) return el('button', { type: 'button', class: `pl-big${l.profit < 0 ? ' is-loss' : ''}`, id, onclick: () => openBore(app, bill.id, { saved }) }, [
        el('span', { text: l.profit < 0 ? 'This bore may have lost about' : 'You may have earned about' }), el('b', { text: inr(Math.abs(about(l.profit))) }), el('small', { text: `${sub}. Tap to see how` })]);
    const ic = el('span', { class: 'pl-ic', 'aria-hidden': 'true' }); ic.innerHTML = svg3d('trending-up', 32);
    return el('button', { type: 'button', class: `pl-after${l.profit < 0 ? ' is-loss' : ''}`, id, onclick: () => openBore(app, bill.id, { saved }) }, [ic,
        el('span', { class: 'pl-t' }, [el('b', { text: `${l.profit < 0 ? 'This bore may have lost' : 'You may have earned'} about ${inr(Math.abs(about(l.profit)))}` }), el('small', { text: sub })]),
        el('span', { class: 'pl-go', 'aria-hidden': 'true', text: '›' })]);
}

/** On "Work details saved": now the hours are known, and with them the diesel, so this is nearer than the line under the bill (owner, 31 Dec 2026). */
export const workProfitRow = (app, bill, { big = false } = {}) => {
    const no = canSeePnl() && !isAgent(app) && bill ? hoursDoubt(app.history, bill, { rigOf: billRigId, counts: takesWork }) : null; // hours that cannot be right give a profit that cannot be right
    if (no) return el('p', { class: 'pl-doubt', id: 'profitWaits', text: no.bores ? `${no.bores} bore${no.bores === 1 ? '' : 's'} before this one ${no.bores === 1 ? 'has' : 'have'} no work details, so ${no.bores === 1 ? 'its' : 'their'} hours are counted here. Fill ${no.bores === 1 ? 'it' : 'them'} in to see what this bore earned.` : `${no.hours.toLocaleString('en-IN')} hours for one bore: check the hour meter. Then you see what it earned.` });
    const hours = boreSpeed(bill?.work || {}, bill?.snapshot || {}).hours; return boreLine(app, bill, { big, id: 'profitAfterWork', sub: hours > 0 ? `Counted with ${hours.toLocaleString('en-IN')} compressor hour${hours === 1 ? '' : 's'}. Only you see this` : undefined }); };
/** Profit in the popup of a saved bill (BillDetailMixin), under Work details. */
export const billProfitRow = (app, bill) => boreLine(app, bill, { id: 'bdmProfitRow' });

const monthName = (m) => new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1, 1).toLocaleDateString('en-IN', { month: 'long' });
export function initMoneyLine(app) {
    if (typeof document === 'undefined' || !app) return;
    app.workProfitRow = (bill, o) => workProfitRow(app, bill, o);
    app.openMoney = (o) => openPnl(app, o && o.tab ? o : {});

    // ---- under a bill just saved
    const box = document.getElementById('postSaveShareContainer');
    let after = null;
    const paintAfter = () => {
        const bill = app.loadedHistoryBillId && app.isBillSavedAndReadyToShare !== false ? (app.history || []).find((b) => b.id === app.loadedHistoryBillId) : null;
        const row = box && bill ? boreLine(app, bill, { saved: true, id: 'profitAfterSave', sub: FEATURES.workDetails && takesWork(bill) && !bill.work ? 'Closer after Work details. Only you see this' : undefined }) : null;
        after?.remove();
        after = row;
        if (row) box.appendChild(row);
    };

    // ---- the last row of Billed / Received / Due on Bills
    const card = document.getElementById('historyTotalsStrip');
    const line = el('button', { type: 'button', class: 'mn-billsline', id: 'moneyLine', hidden: true, onclick: () => (isAgent(app) ? app.switchTab('tab-home') : openPnl(app)) });
    card?.append(line);
    const paintLine = () => {
        if (!card) return;
        // An agent sees the same profit here as on Home (rig cost and pipes used).
        const agent = isAgent(app);
        const x = !canSeePnl() ? null : agent ? agentMonth({ bills: app.history || [], pre: advanceMoney(app), cash: readCash(), tools: readTools(), defaultRig: billRigId({}), month: thisMonth() }) : quietBook(app) ? monthPnl(app) : null;
        line.hidden = !x || (!x.billed && !x.fixed && !x.other);
        if (line.hidden) return;
        const ic = el('span', { class: 'mn-bl-ic', 'aria-hidden': 'true' }); ic.innerHTML = svg3d('trending-up', 28);
        line.replaceChildren(ic, el('span', { class: 'mn-bl-tx', text: `${monthName(thisMonth())} ${x.profit < 0 ? 'loss' : 'profit'}` }),
            el('strong', { class: x.profit < 0 ? 'is-loss' : '', text: `${agent ? '' : 'about '}${inr(Math.abs(agent ? x.profit : about(x.profit)))}` }), el('span', { class: 'mn-bl-go', 'aria-hidden': 'true' }));
    };
    const safe = (fn) => () => { try { fn(); } catch (e) { console.warn('[pnl]', e); } };
    const orig = app.switchTab.bind(app);
    app.switchTab = (tabId, ...rest) => { const r = orig(tabId, ...rest); if (tabId === 'tab-history') safe(paintLine)(); return r; };
    const calc = app.calculateAndRender?.bind(app);
    if (calc) app.calculateAndRender = (...a) => { const r = calc(...a); if (after || app.loadedHistoryBillId) safe(paintAfter)(); return r; };
    window.addEventListener('drillrig:pnl', safe(paintLine));
    window.addEventListener('drillrig:pnl-fixed', safe(() => { paintLine(); paintAfter(); }));
    window.addEventListener('drillrig:cash-changed', safe(paintLine));
    onAccessChange(safe(paintLine));
    safe(paintLine)();
}
