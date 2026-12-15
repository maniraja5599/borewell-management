// New Bill: pipe stock under each casing card (owner, 15 Dec 2026): "Stock 340 → 280 ft",
// "Stock 40 ft · 20 ft short", "No pipe from stock", "Quotation · stock not used".
// Final bills only (a quotation takes no pipe); 7″ "Drilling only" takes no pipe; red when the
// rig does not have enough. Editing a saved bill counts only the change. Shown only after the
// rig's stock is set up (Menu → Stock) and to people who may see stock.
// The numbers come from stockMath.stockSummary — the same count Menu → Stock shows.
import { can, getCurrentRig } from '../../cloud/access.js';
import { billRigId, multiRig } from '../team/rigFilter.js';
import { stockSummary, usesPipe7 } from './stockMath.js';

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const n = (v) => Math.round(v).toLocaleString('en-IN').replace('-', '−');
const ft = (v) => `${n(v)} ft`;

/**
 * Pure: what one casing line says.
 * @returns {{ text: string, tone: 'ok'|'bad'|'muted' }}
 */
export function stockLineFor({ balance, savedUse = 0, nowUse = 0, quotation = false, drillOnly = false }) {
    const before = num(balance) + num(savedUse);
    if (quotation) return { text: 'Quotation · stock not used', tone: 'muted' };
    if (drillOnly) return { text: 'No pipe from stock', tone: 'muted' };
    const use = Math.max(0, num(nowUse));
    if (!use) return { text: `Stock ${ft(before)}`, tone: before < 0 ? 'bad' : 'muted' };
    const after = before - use;
    if (after < 0) return { text: `Stock ${ft(before)} · ${ft(-after)} short`, tone: 'bad' };
    return { text: `Stock ${n(before)} → ${ft(after)}`, tone: 'ok' };
}

export function initBillStockLines(app, { readStock, names }) {
    const cards = {
        casing1: document.getElementById('pvc7Length')?.closest('.nb-stepper-card'),
        casing2: document.getElementById('pvc10Length')?.closest('.nb-stepper-card')
    };
    const lines = {};
    for (const [key, card] of Object.entries(cards)) {
        if (!card) continue;
        const line = document.createElement('div');
        line.className = 'nb-stock-line';
        line.dataset.casing = key;
        line.setAttribute('aria-live', 'polite');
        line.hidden = true;
        card.appendChild(line);
        lines[key] = line;
    }

    const savedBill = () => (app.loadedHistoryBillId ? (app.history || []).find((b) => b.id === app.loadedHistoryBillId) : null);
    const summary = (rigId) => stockSummary({ entries: readStock(), bills: app.history || [], rigId, rigOf: billRigId });

    /** "7″ 340 ft · 10″ 60 ft" for a rig card, or '' when its stock is not set up. */
    app.rigStockText = (rigId) => {
        if (!can('stock')) return '';
        const s = summary(multiRig() ? rigId : null);
        if (!s.tracking) return '';
        const n = names(app);
        return `${n.casing1} ${ft(s.casing1.balance)} · ${n.casing2} ${ft(s.casing2.balance)}`;
    };

    function refresh() {
        const hideAll = () => { for (const l of Object.values(lines)) l.hidden = true; };
        if (!can('stock') || app.isSavedBillReadOnly) return hideAll();
        const saved = savedBill();
        const rigId = multiRig() ? (saved ? billRigId(saved) : getCurrentRig()?.id || null) : null;
        const s = summary(rigId);
        if (!s.tracking) return hideAll();
        const st = app.state || {};
        const quotation = st.docType === 'QUOTATION';
        const snap = saved?.snapshot;
        const savedInvoice = snap?.docType === 'INVOICE';
        const savedUse = {
            casing1: savedInvoice && usesPipe7(snap) ? Math.max(0, num(snap.pvc7Length)) : 0,
            casing2: savedInvoice ? Math.max(0, num(snap.pvc10Length)) : 0
        };
        const nowUse = { casing1: num(st.pvc7Length), casing2: num(st.pvc10Length) };
        for (const [key, line] of Object.entries(lines)) {
            const r = stockLineFor({
                balance: s[key].balance,
                savedUse: savedUse[key],
                nowUse: nowUse[key],
                quotation,
                drillOnly: key === 'casing1' && st.pvc7Mode === 'drill'
            });
            line.hidden = !r;
            if (!r) continue;
            line.textContent = r.text;
            line.className = `nb-stock-line is-${r.tone}`;
        }
    }

    app.refreshBillStockLines = () => { try { refresh(); } catch (e) { console.warn('[stock line]', e); } };
    const origCalc = app.calculateAndRender?.bind(app);
    if (origCalc) app.calculateAndRender = (...args) => { const r = origCalc(...args); app.refreshBillStockLines(); return r; };
    app.refreshBillStockLines();
    app.renderRigBox?.(); // rig cards now show each rig's stock
}
