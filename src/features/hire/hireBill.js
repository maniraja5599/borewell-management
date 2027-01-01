// The rig's side of a bill (owner, 23 Dec 2026, canvas "DrillRig for agents" 5, 6 and 8): the "Rig cost" card
// on New Bill, its row on a saved bill, the save hook (HistoryMixin), and "Who got the money?" in Record
// Payment. What is typed lives in app.state.hire like the agent's booking; on the bill it is item.hire,
// beside the snapshot, so it can never print on the party's paper.
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { el, btn, openSheet, seg } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { slot3d } from '../../ui/icons3d.js';
import { inr } from '../../ui/ledger.js';
import { onAccessChange } from '../../cloud/access.js';
import { usesPipe7 } from '../stock/stockMath.js';
import { PIPES, RIG_MODE, ownPipes, pipeFeet, rigCost, withCosts } from './hireMath.js';
import { canHire, isAgent, pipePrices, seesProfit, showsHire, workAs } from './hireStore.js';
import { openBoreRates, pickHire, rigPic } from './hireUI.js';

/* ------------------------------------------------------------------ save hook */

const paidRig = (item) => (item.payments || []).filter((p) => p?.mode === RIG_MODE);

/** Put the rig cost on a bill being saved. Someone who may not see it never drops or changes the rig. */
export function applyHire(app, item) {
    if (!item?.snapshot) return;
    const typed = canHire() ? app.state?.hire : item.hire;
    const hire = withCosts(typed && { ...typed, ...freshPrices(app, typed) }, item.snapshot);
    if (hire) item.hire = hire; else if (!paidRig(item).length) delete item.hire;
    // The party's money went to the rig of this bill: a corrected rig takes those payments along.
    if (item.hire) item.payments = (item.payments || []).map((p) => (p?.mode === RIG_MODE && p.toRig !== item.hire.id ? { ...p, toRig: item.hire.id } : p));
}
/** A pipe price that was not known when the rig was chosen (bought and entered later) is filled in now. */
function freshPrices(app, hire) {
    if (PIPES.every(([k]) => hire.pipeRate?.[k] > 0)) return {};
    const now = pipePrices(app);
    return { pipeFt: hire.pipeFt || now.pipeFt, pipeRate: Object.fromEntries(PIPES.map(([k]) => [k, hire.pipeRate?.[k] || now.pipeRate[k]])) };
}

/** A rig chosen for a bore: its rates, and whose pipe as on the bill before. */
function fromRig(app, rig, was = null) {
    const last = (app.history || []).find((b) => b?.hire?.id === rig.id && !b.deleted) || (app.history || []).find((b) => b?.hire && !b.deleted);
    const own = (storage.getList(STORAGE_KEYS.stock) || []).length > 0;
    const pipe = was?.pipe || last?.hire.pipe || Object.fromEntries(PIPES.map(([k]) => [k, own ? 'mine' : 'rig']));
    return { id: rig.id, name: rig.name, rates: rig.rates, pipe: { ...pipe }, extra: 0, ...pipePrices(app) };
}

/* ------------------------------------------------------------------ the editor (New Bill card, saved bill) */

const sizeName = (app, k) => (k === 'pvc5' ? '5"' : k === 'casing1' ? app.getCasing1ShortName?.() || '7"' : app.getCasing2ShortName?.() || '10"');
const ft = (n) => `${Math.round(n).toLocaleString('en-IN')} ft`;
const line = (name, value, cls = '') => el('div', { class: `hr-line${cls}` }, [el('span', { text: name }), el('strong', { text: value })]);

function costLines(app, c) {
    return c.lines.map((l) => {
        if (l.key === 'drill') return line(l.from ? `Drilling ${l.from}${l.to === Infinity ? ' ft on' : `–${l.to}`}, ${ft(l.ft)} × ₹${l.rate}` : `Drilling, ${ft(l.ft)} × ₹${l.rate}`, inr(l.amount));
        if (l.key === 'bata') return line(l.n > 1 ? `Bata, ${l.n} bores × ${inr(l.rate)}` : 'Bata', inr(l.amount));
        if (l.key === 'extra') return line('Extra', inr(l.amount));
        const name = sizeName(app, l.key);
        return line(l.mine ? `${name} casing ${ft(l.ft)}, my pipe` : `${name} casing, ${ft(l.ft)} × ₹${l.rate}`, inr(l.amount));
    });
}

/** Everything under the rig's name. h = the hire now, set(patch) saves and draws again, snap = the bill, total / gst in ₹. */
function editor(app, { h, set, snap, total, gst, idp }) {
    const feet = pipeFeet(snap);
    const used = PIPES.map(([k]) => k).filter((k) => feet[k] > 0);
    const cost = rigCost(h, snap);
    const own = ownPipes(h, snap);
    const missing = cost.lines.filter((l) => l.ft && !l.mine && !(l.rate > 0));
    const profit = total - gst - cost.total - own.amount;
    const plus = [gst ? `GST ${inr(gst)}` : '', `rig ${inr(cost.total)}`, own.amount ? `${own.pipes} pipe${own.pipes === 1 ? '' : 's'} ${inr(own.amount)}` : ''].filter(Boolean);
    return [
        el('button', { type: 'button', class: 'lg-from hr-pick', onclick: () => pickHire(app, h.id, (rig) => set(rig.id === h.id ? {} : fromRig(app, rig, h))) }, [
            rigPic(), el('span', { class: 'lg-dtx' }, [el('strong', { text: h.name })]), icon('chevron-right')]),
        ...used.map((k) => el('div', {}, [
            el('span', { class: 'lg-lab', text: used.length > 1 ? `Whose ${sizeName(app, k)} pipe?` : 'Whose pipe?' }),
            seg(`${idp}_${k}`, [{ key: 'mine', label: 'My pipe' }, { key: 'rig', label: "Rig's pipe" }], h.pipe?.[k] === 'rig' ? 'rig' : 'mine', (v) => set({ pipe: { ...h.pipe, [k]: v } }))
        ])),
        cost.lines.length ? el('div', { class: 'hr-lines' }, [...costLines(app, cost), line('Pay the rig', inr(cost.total), ' is-total')])
            : el('p', { class: 'hr-free', text: 'Type the depth. The rig cost shows here.' }),
        missing.length ? el('p', { class: 'lg-hint is-warn', text: `No rate for ${missing.map((l) => (l.key === 'drill' ? 'drilling' : `the rig's ${sizeName(app, l.key)} pipe`)).join(' and ')}. Tap Change rates.` }) : null,
        el('button', { type: 'button', class: 'agb-link hr-rates', onclick: () => openBoreRates(app, h, (p) => set(p)) }, [el('span', { text: 'Change rates for this bore' })]),
        cost.lines.length && seesProfit() ? el('div', { class: `hr-profit${profit < 0 ? ' is-loss' : ''}` }, [
            el('div', {}, [el('span', { text: profit < 0 ? 'My loss' : 'My profit' }), el('strong', { text: inr(Math.abs(profit)) })]),
            el('small', { text: `${inr(total)} − ${plus.join(' − ')}` }),
            own.unknown ? el('small', { text: 'Price of your pipe is not known. Add its purchase in Stock.' }) : null
        ].filter(Boolean)) : null
    ].filter(Boolean);
}

/* ------------------------------------------------------------------ New Bill card */

let host = null;
let drawn = '';
const billNow = (app) => app.lastResult || app.state || {};
const typed = (b) => Number(b.totalDepth) > 0 || PIPES.some(([, f]) => Number(b[f]) > 0);

function setHire(app, h) {
    if (!app.state) return;
    if (h) app.state.hire = h; else delete app.state.hire;
    app.persistCurrentSession?.();
    app.refreshBillStockLines?.(); // the rig's pipe does not come from our stock
    draw(app);
}

function draw(app) {
    if (!host) return;
    const h = app.state?.hire || null;
    const b = billNow(app);
    host.hidden = !canHire() || (!showsHire(app) && !h) || !typed(b);
    if (host.hidden) { drawn = ''; host.replaceChildren(); return; }
    // Drawn again only when something in it changed: this runs on every key of the bill.
    const sig = JSON.stringify([h, b.totalDepth, b.oldBoreDepth, b.drillingType, usesPipe7(b), PIPES.map(([, f]) => b[f]), b.grandTotal, b.gstAmount, b.bores, workAs(app)]);
    if (sig === drawn) return;
    drawn = sig;
    const choose = () => pickHire(app, h?.id, (rig) => setHire(app, fromRig(app, rig)));
    host.replaceChildren(...[
        el('div', { class: 'hr-head' }, [slot3d('hr-ic', 'hand-coins', 34), el('span', {}, [el('strong', { text: 'Rig cost' }), el('small', { text: 'Only you see this. Never on the bill.' })])]),
        // Own rigs too: which kind drilled this bore. An agent has no rig, so there is nothing to ask.
        !isAgent(app) ? seg('hrWho', [{ key: 'own', label: 'My rig' }, { key: 'hire', label: 'Hired rig' }], h ? 'hire' : 'own', (k) => { if (k === 'own') setHire(app, null); else { choose(); drawn = ''; draw(app); } }) : null,
        ...(h ? editor(app, { h, set: (p) => setHire(app, { ...h, ...p }), snap: b, total: Math.round(Number(b.grandTotal) || 0), gst: b.gstEnabled ? Math.round(Number(b.gstAmount) || 0) : 0, idp: 'hrPipe' })
            : isAgent(app) ? [btn('Choose the rig', { kind: 'soft', ic: 'plus', cls: 'lg-wide', onclick: choose })] : [])
    ].filter(Boolean));
    paintIcons();
}

/* ------------------------------------------------------------------ saved bill */

function savedRow(app, item) {
    const h = item.hire;
    const sub = h ? [`Pay ${inr(h.cost)}`, h.pipes ? `my ${h.pipes} pipe${h.pipes === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ') : 'Which rig drilled it? Tap to add the cost.';
    return el('button', { type: 'button', class: 'sbv-work', id: 'bdmHireRow', onclick: () => openBillHire(app, item.id) }, [
        el('span', { class: 'sbv-work-ico', 'aria-hidden': 'true' }, [slot3d('', 'rig', 26)]),
        el('span', { class: 'sbv-work-txt' }, [el('strong', { text: h ? h.name : 'Rig cost' }), el('small', { text: sub })]),
        el('span', { class: 'sbv-work-go', text: h ? 'Change' : 'Add' })
    ]);
}

/** Add, change or take away the rig of a saved bill. The party's amount and payments stay as they are. */
export function openBillHire(app, billId) {
    const item = (app.history || []).find((x) => x.id === billId);
    if (!item || !canHire()) return;
    let h = item.hire ? { ...item.hire } : null;
    const snap = item.snapshot;
    const pick = () => pickHire(app, h?.id, (rig) => {
        if (!sheet) open();
        h = fromRig(app, rig, h);
        paint();
    });
    let sheet = null;
    const open = () => { sheet = openSheet({ title: 'Rig cost', sub: `#${item.billNo} · ${item.custName || ''}`, ic: 'hand-coins', save: { onSave: () => save(h) } }); };
    function save(next) {
        const at = (app.history || []).findIndex((x) => x.id === billId);
        if (at < 0) return;
        const old = app.history[at];
        if (!next && paidRig(old).length) { sheet.say('The party paid this rig directly. Change that payment first.'); return; }
        const rec = { ...old, updatedAt: new Date().toISOString() };
        const hire = withCosts(next && { ...next, ...freshPrices(app, next) }, rec.snapshot);
        if (hire) {
            rec.hire = hire;
            if (paidRig(rec).length) rec.payments = rec.payments.map((p) => (p?.mode === RIG_MODE ? { ...p, toRig: hire.id } : p));
        } else delete rec.hire;
        app.history[at] = rec;
        app.saveToStorage(STORAGE_KEYS.history, app.history, []);
        if (app.loadedHistoryBillId === billId) setHire(app, hire);
        sheet.close();
        app.renderHistoryList?.();
        if (app.activeDetailBillId === billId) app.openBillDetailModal(billId);
        app.showToast?.(hire ? `✅ ${hire.name}: ${inr(hire.cost)} to pay` : 'Rig taken off this bill');
    }
    function paint() {
        sheet.body.replaceChildren(...editor(app, { h, set: (p) => { h = { ...h, ...p }; paint(); }, snap, total: Math.round(Number(snap.grandTotal) || 0), gst: snap.gstEnabled ? Math.round(Number(snap.gstAmount) || 0) : 0, idp: 'hsPipe' }),
            item.hire ? btn('Remove the rig', { kind: 'danger', cls: 'tt-wide', onclick: () => save(null) }) : '');
        paintIcons();
    }
    if (h) { open(); paint(); } else pick();
}

/* ------------------------------------------------------------------ Record Payment: who got the money? */

function initWhoGot(app) {
    const modes = document.getElementById('rpmModePills');
    if (!modes) return;
    let to = 'me';
    const box = el('div', { class: 'hr-got', id: 'rpmWhoGot', hidden: true });
    modes.before(box);
    const bill = () => (app.history || []).find((h) => h.id === app.activeRecordPayBillId);
    const paint = () => {
        const h = bill()?.hire;
        if (!h?.id) to = 'me';
        box.hidden = !h?.id;
        modes.hidden = to === 'rig';
        box.replaceChildren(...(h?.id ? [
            el('span', { class: 'lg-lab', text: 'Who got the money?' }),
            seg('rpmGot', [{ key: 'me', label: 'Me' }, { key: 'rig', label: 'The rig' }], to, (k) => { to = k; paint(); app.paintPaymentSave?.(); }),
            to === 'rig' ? el('div', { class: 'hr-gotrig' }, [rigPic(), el('span', {}, [el('strong', { text: h.name }), el('small', { text: 'The party has less to pay, and you have less to pay the rig. It does not come into your cash.' })])]) : null
        ].filter(Boolean) : []));
    };
    const set = (v) => { to = v; paint(); };
    /** The hired rig that got this payment, or null (PaymentsMixin asks on Save). */
    app.rpmToRig = () => (to === 'rig' ? bill()?.hire?.id || null : null);
    after(app, 'openRecordPaymentModal', () => set('me'));
    after(app, 'clearRecordPaymentForm', () => set('me'));
    after(app, 'startEditBillPaymentEntry', (r, billId, payId) => {
        const p = (bill()?.payments || []).find((x) => String(x.id) === String(payId));
        set(p?.mode === RIG_MODE ? 'rig' : 'me');
    });
}

function after(app, name, fn) {
    const orig = app[name]?.bind(app);
    if (!orig) return;
    app[name] = (...args) => { const r = orig(...args); try { fn(r, ...args); } catch (e) { console.warn('[hire]', e); } return r; };
}

export function initHireBill(app) {
    if (typeof document === 'undefined' || host) return;
    const at = document.getElementById('agentCommissionCard') || document.getElementById('progCasingSection');
    if (!at) return;
    host = el('div', { class: 'ui-card hr-card', id: 'rigCostCard', hidden: true });
    at.after(host);
    after(app, 'exitSavedBillMode', (r, reset = true) => { if (reset !== false) setHire(app, null); });
    after(app, 'loadBillFromHistory', (r, id) => { const b = (app.history || []).find((x) => x.id === id); setHire(app, b?.hire ? { ...b.hire } : null); });
    after(app, 'calculateAndRender', () => draw(app));
    after(app, 'openBillDetailModal', (r, id) => {
        document.getElementById('bdmHireRow')?.remove();
        const item = (app.history || []).find((x) => x.id === id);
        const status = document.querySelector('#bdmBodyContent .sbv-status');
        if (!item || !status || !canHire() || (!item.hire && workAs(app) === 'rig')) return;
        status.after(savedRow(app, item));
    });
    initWhoGot(app);
    onAccessChange(() => draw(app));
    window.addEventListener('drillrig:work-as', () => { drawn = ''; draw(app); });
    draw(app);
}
