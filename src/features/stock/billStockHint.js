// New Bill: "How many pipes are left?" for people who never counted their stock (owner's pick A, 26 Dec 2026).
// A small line under the casing cards with one question behind it. Pipes first; on a later bill the same line comes under
// Other items ("Count End cap too?"). Not on the first 2 bills, never on a quotation or with the customer's pipe.
// "Not now" hides it for 10 bills; the second "Not now" ends it on this phone.
// The count is of now, before this bore: final bills of the same day that are saved already are added back, so that
// "Stock 40 → 38 pipes" says exactly what was counted.
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { typedBores } from '../../core/bores.js';
import { ourPipe } from '../../core/hired.js';
import { PVC5_NAME } from '../../core/boreSize.js';
import { can, canCreateBill, getCurrentRig, isViewer } from '../../cloud/access.js';
import { billRigId, multiRig } from '../team/rigFilter.js';
import { el, btn, openSheet, countBox } from '../../ui/sheet.js';
import { slot3d } from '../../ui/icons3d.js';
import { todayYmd } from '../workers/workersMath.js';
import { billDay, makeStockEntry, pipesUsed, stockSettings, stockSummary } from './stockMath.js';
import { billQty, isItemEntry, isWork, itemKey, itemStock, makeItemEntry, qtyText } from './otherStockMath.js';
import { KEY5, showsFive } from './pipe5.js';

const KEY = 'drillrig_stock_hint'; // { no: times "Not now", at: final bills then, done: final bills at the last count }
export const FIRST_BILLS = 2;
export const REST_BILLS = 10;
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/* ---------- pure: used by the tests ---------- */
const isFinal = (b) => b && !b.deleted && b.snapshot?.docType === 'INVOICE';
/** May a hint show now? bills = final bills made so far. */
export function hintOpen({ no = 0, at = 0, done = -1 } = {}, bills = 0) {
    if (bills < FIRST_BILLS || no >= 2) return false;
    if (done >= bills) return false; // counted something on this very bill: the next question waits for a later one
    return !no || bills >= at + REST_BILLS;
}
/** Final bills of this rig from that day on: they are in the count of "now", but the stock maths takes them out again. */
export const savedSince = (bills, day, rigId, rigOf) => (bills || []).filter((b) => isFinal(b) && billDay(b) >= day && billDay(b) !== '' && (!rigId || rigOf(b) === rigId));
/** The first thing on this bill that can be counted and is not yet: { key, name, unit }. */
export function itemToCount(rows, tracked, skip = []) {
    for (const r of rows || []) {
        const name = String(r?.name || '').trim(); const key = itemKey(name);
        const amount = num(r?.amount) || num(r?.rate) * (num(r?.qty) || 1);
        if (key && amount > 0 && !isWork(name) && !tracked.has(key) && !skip.includes(key)) return { key, name, unit: r.unit === 'ft' ? 'ft' : r.unit === 'set' ? 'set' : 'nos' };
    }
    return null;
}

/* ---------- on the page ---------- */
const readState = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; } };
const writeState = (s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage full: the hint may come again */ } };
const readStock = () => storage.getList(STORAGE_KEYS.stock) || [];
const saveStock = (app, list) => (app.saveToStorage ? app.saveToStorage(STORAGE_KEYS.stock, list) : (storage.setList(STORAGE_KEYS.stock, list), true));

export function initBillStockHint(app, { names }) {
    const line = (id) => { const d = el('div', { id, class: 'nb-stock-hint' }); d.hidden = true; return d; };
    const pipeHint = line('nbPipeHint');
    const itemHint = line('nbItemHint');
    const itemLines = el('div', { id: 'nbItemStock', 'aria-live': 'polite' });
    document.getElementById('pvc10Length')?.closest('.nb-stepper-card')?.after(pipeHint); // its own row under both casing cards
    document.getElementById('extraItemsBox')?.append(itemLines, itemHint);

    const finals = () => (app.history || []).filter(isFinal).length;
    const rigNow = () => (multiRig() ? getCurrentRig()?.id || null : null);
    /** The day the count starts: the bill's own day when it is before today, else this bill would not take its pipes out. */
    const startDay = () => { const d = document.getElementById('billDateInput')?.value || ''; const t = todayYmd(); return /^\d{4}-\d{2}-\d{2}$/.test(d) && d < t ? d : t; };
    const row = (ic, title, sub, onclick) => [slot3d('nb-hint-pic', ic, 30), el('span', {}, [el('strong', { text: title }), sub ? el('small', { text: sub }) : null].filter(Boolean)), btn('Count', { kind: 'pri', onclick })];
    const allPipes = () => { const st = app.state || {}; const all = typedBores(st).length ? app.lastResult || st : st;
        return { casing1: st.pvc7Mode === 'drill' || !ourPipe(st, 'casing1') ? 0 : num(all.pvc7Length), casing2: ourPipe(st, 'casing2') ? num(all.pvc10Length) : 0 }; };

    const notNow = (sheet) => { const s = readState(); writeState({ ...s, no: num(s.no) + 1, at: finals() }); sheet.close(); refresh(); };
    const saved = (sheet) => { writeState({ ...readState(), done: finals() }); sheet.close(); window.dispatchEvent(new CustomEvent('drillrig:stock-changed')); app.refreshBillStockLines?.(); app.renderRigBox?.(); refresh(); app.showToast?.('Saved. Bills count it for you now.'); };
    const store = (entries) => { const bad = entries.find((e) => e.error); if (bad) return bad.error; return saveStock(app, [...entries.map((e) => e.entry), ...readStock()]) ? '' : 'Could not save. Try again.'; };
    const sums = (take, left) => el('div', { class: 'nb-hint-sums' }, [el('div', {}, [el('span', { text: 'This bill takes' }), el('b', { text: take })]), el('div', { class: left.bad ? 'is-bad' : 'is-left' }, [el('span', { text: left.bad ? 'Not enough: short by' : 'Left after this bill' }), el('b', { text: left.text })])]);
    const sheetFor = (title, sub, ic) => { const s = openSheet({ title, sub, ic }); s.body.classList.add('nb-hint-sheet'); return s; };

    function countPipes() {
        const rigId = rigNow(); const n = names(app); const { pipeFt } = stockSettings(app.brand); const use = allPipes();
        const sheet = sheetFor('How many pipes are on the rig now?', 'Count them before this bore.', 'cylinder');
        const words = (ft) => { const c = Math.round(ft / pipeFt * 10) / 10; return `${c.toLocaleString('en-IN')} pipe${c === 1 ? '' : 's'}`; };
        const err = el('p', { class: 'tt-msg', role: 'alert' }); err.hidden = true;
        const parts = ['casing1', 'casing2'].map((key) => {
            const slot = el('div'); let typed = false;
            const show = () => { const ft = box.value() * pipeFt; if (!use[key] || !typed) { slot.replaceChildren(); return; } const left = ft - use[key]; slot.replaceChildren(sums(words(use[key]), { bad: left < 0, text: words(Math.abs(left)) })); };
            const box = countBox(`nbHint_${key}`, { value: 0, max: 5000, after: (c) => `pipe${c === 1 ? '' : 's'}`, label: `${n[key]} pipes on the rig now`, onChange: () => { typed = true; err.hidden = true; show(); } });
            return { key, box, show, el: el('div', {}, [el('div', { class: 'sh-lab', text: `${n[key]} PIPES` }), box.el, slot]) };
        });
        const save = () => {
            const [a, b] = parts.map((x) => x.box.value());
            // Nothing typed: ask, never start at 0 by an empty tap. Really none on the rig = Menu > Stock says so itself.
            if (!a && !b) { err.textContent = 'Type how many pipes are on the rig.'; err.hidden = false; return; }
            const day = startDay(); const back = savedSince(app.history, day, rigId, billRigId).map(pipesUsed);
            const b1 = back.reduce((s, x) => s + x.p1, 0); const b2 = back.reduce((s, x) => s + x.p2, 0); const t = Date.now();
            const list = [makeStockEntry({ type: 'opening', date: day, casing1Pipes: a, casing2Pipes: b, pipeFt, note: 'Counted on New Bill', rigId }, new Date(t))];
            if (b1 || b2) list.push(makeStockEntry({ type: 'adjust', date: day, casing1Ft: b1, casing2Ft: b2, note: 'Bills saved before the count', rigId }, new Date(t + 1)));
            const bad = store(list); if (bad) { err.textContent = bad; err.hidden = false; return; }
            saved(sheet);
        };
        sheet.body.replaceChildren(...parts.map((x) => x.el), err, btn('Save the count', { kind: 'pri', cls: 'tt-wide', onclick: save }), btn('Not now', { cls: 'tt-wide nb-hint-no', onclick: () => notNow(sheet) }));
    }
    function countItem(it) {
        const rigId = rigNow(); const use = billQty({ snapshot: app.state }, it.key);
        const sheet = sheetFor(`How many of "${it.name}" are on the rig now?`, 'Count them before this bore.', 'package');
        const err = el('p', { class: 'tt-msg', role: 'alert' }); err.hidden = true; const slot = el('div'); let typed = false;
        const box = countBox('nbHint_item', { value: 0, max: 100000, decimal: it.unit === 'ft', after: () => (it.unit === 'nos' ? '' : it.unit), label: `${it.name} on the rig now`, onChange: (v) => { typed = true; err.hidden = true; slot.replaceChildren(sums(qtyText(use, it.unit), { bad: v < use, text: qtyText(Math.abs(v - use), it.unit) })); } });
        const save = () => {
            if (!typed) { err.textContent = 'Type how many are on the rig.'; err.hidden = false; return; }
            const day = startDay(); const back = savedSince(app.history, day, rigId, billRigId).reduce((s, b) => s + billQty(b, it.key), 0); const t = Date.now();
            const list = [makeItemEntry({ kind: 'opening', name: it.name, unit: it.unit, qty: box.value(), day, rigId, note: 'Counted on New Bill' }, new Date(t))];
            if (back) list.push(makeItemEntry({ kind: 'adjust', name: it.name, unit: it.unit, qty: back, day, rigId, note: 'Bills saved before the count' }, new Date(t + 1)));
            const bad = store(list); if (bad) { err.textContent = bad; err.hidden = false; return; }
            saved(sheet);
        };
        sheet.body.replaceChildren(box.el, slot, err, btn('Save the count', { kind: 'pri', cls: 'tt-wide', onclick: save }), btn('Not now', { cls: 'tt-wide nb-hint-no', onclick: () => notNow(sheet) }));
    }

    function refresh() {
        pipeHint.hidden = true; itemHint.hidden = true; itemLines.replaceChildren();
        const st = app.state || {};
        if (!can('stock') || isViewer() || app.isSavedBillReadOnly || st.docType !== 'INVOICE') return;
        const rigId = rigNow(); const entries = readStock(); const bills = app.history || [];
        const openBill = app.loadedHistoryBillId ? bills.find((b) => b.id === app.loadedHistoryBillId) : null;
        const itemRig = openBill && multiRig() ? billRigId(openBill) : rigId;
        const five = showsFive(app, entries);
        const counted = itemStock({ entries, bills, rigId: itemRig, rigOf: billRigId }).filter((x) => !(five && x.key === KEY5));
        // What the counted other items on this bill leave
        for (const it of counted) {
            const use = billQty({ snapshot: st }, it.key); if (!use) continue;
            const before = it.balance + (isFinal(openBill) ? billQty(openBill, it.key) : 0); const after = Math.round((before - use) * 10) / 10;
            itemLines.append(el('div', { class: `nb-stock-line is-${after < 0 ? 'bad' : 'ok'}`, text: after < 0 ? `${it.name}: stock ${qtyText(before, it.unit)}, ${qtyText(-after, it.unit)} short` : `${it.name}: stock ${qtyText(before, it.unit)} → ${qtyText(after, it.unit)}` }));
        }
        if (openBill || !canCreateBill() || !hintOpen(readState(), finals())) return;
        const pipesCounted = stockSummary({ entries, bills: [], rigId, rigOf: billRigId }).tracking;
        const use = allPipes();
        if (!pipesCounted) {
            if (!use.casing1 && !use.casing2) return;
            pipeHint.replaceChildren(...row('cylinder', 'How many pipes are left?', 'Count once. Bills take them out.', countPipes)); pipeHint.hidden = false;
            return;
        }
        const tracked = new Set(entries.filter((e) => isItemEntry(e) && (!rigId || billRigId(e) === rigId)).map((e) => itemKey(e.key || e.name)));
        const it = itemToCount(st.extraItems, tracked, [KEY5, itemKey(PVC5_NAME)]);
        if (it) { itemHint.replaceChildren(...row('package', `Count ${it.name} too?`, '', () => countItem(it))); itemHint.hidden = false; }
    }
    const safe = () => { try { refresh(); } catch (e) { console.warn('[stock hint]', e); } };
    const orig = app.calculateAndRender?.bind(app);
    if (orig) app.calculateAndRender = (...args) => { const r = orig(...args); safe(); return r; };
    window.addEventListener('drillrig:stock-changed', safe);
    safe();
}
