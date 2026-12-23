// New Bill: pipe stock under each casing card (owner, 15 Dec 2026): "Stock 340 → 280 ft",
// counted in pipes since 21 Dec 2026 (canvas "New Bill final"): "Stock 120 → 118 pipes", "2 pipes short".
// "Stock 40 ft · 20 ft short", "No pipe from stock", "Quotation · stock not used".
// Final bills only (a quotation takes no pipe); 7″ "Drilling only" takes no pipe; red when the
// rig does not have enough. Editing a saved bill counts only the change. Shown only after the
// rig's stock is set up (Menu → Stock) and to people who may see stock.
// The numbers come from stockMath.stockSummary — the same count Menu → Stock shows.
import { typedBores } from '../../core/bores.js';
import { ourPipe } from '../../core/hired.js';
import { can, getCurrentRig } from '../../cloud/access.js';
import { billRigId, multiRig } from '../team/rigFilter.js';
import { stockSettings, stockSummary, pipesUsed } from './stockMath.js';
import { billQty } from './otherStockMath.js';
import { KEY5, NAME5, fiveStock, showsFive } from './pipe5.js';

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const n = (v) => Math.round(v).toLocaleString('en-IN').replace('-', '−');
const ft = (v) => `${n(v)} ft`;
const p1 = (v, pipeFt) => Math.round(v / pipeFt * 10) / 10;
const pc = (v, pipeFt) => n10(p1(v, pipeFt));
const n10 = (v) => v.toLocaleString('en-IN', { maximumFractionDigits: 1 }).replace('-', '−');
const pipes = (v, pipeFt) => { const c = p1(v, pipeFt); return `${n10(c)} pipe${Math.abs(c) === 1 ? '' : 's'}`; };

/**
 * Pure: what one casing line says.
 * @returns {{ text: string, tone: 'ok'|'bad'|'muted' }}
 */
export function stockLineFor({ balance, savedUse = 0, nowUse = 0, quotation = false, drillOnly = false, pipeFt = 0 }) {
    const before = num(balance) + num(savedUse);
    if (quotation) return { text: 'Quotation · stock not used', tone: 'muted' };
    if (drillOnly) return { text: 'No pipe from stock', tone: 'muted' };
    // pipeFt given: count in pipes (New Bill); else in feet.
    const inPipes = num(pipeFt) > 0;
    const amt = (v) => (inPipes ? pipes(v, pipeFt) : ft(v));
    const bare = (v) => (inPipes ? pc(v, pipeFt) : n(v));
    const use = Math.max(0, num(nowUse));
    if (!use) return { text: `Stock ${amt(before)}`, tone: before < 0 ? 'bad' : 'muted' };
    const after = before - use;
    if (after < 0) return { text: `Stock ${amt(before)} · ${amt(-after)} short`, tone: 'bad' };
    return { text: `Stock ${bare(before)} → ${amt(after)}`, tone: 'ok' };
}

export function initBillStockLines(app, { readStock, names }) {
    const cards = {
        pvc5: document.getElementById('pvc5Card'),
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

    const five = (rigId) => { const entries = readStock(); return showsFive(app, entries) ? fiveStock({ entries, bills: app.history || [], rigId, rigOf: billRigId }) : { tracking: false }; };

    /** "7″ 340 ft · 10″ 60 ft" for a rig card, or '' when its stock is not set up. */
    app.rigStockText = (rigId) => {
        if (!can('stock')) return '';
        const s = summary(multiRig() ? rigId : null);
        const f = five(multiRig() ? rigId : null);
        const text5 = f.tracking ? `${NAME5} ${ft(f.balance)}` : '';
        if (!s.tracking) return text5;
        const n = names(app);
        return `${text5 ? `${text5} · ` : ''}${n.casing1} ${ft(s.casing1.balance)} · ${n.casing2} ${ft(s.casing2.balance)}`;
    };

    function refresh() {
        const hideAll = () => { for (const l of Object.values(lines)) l.hidden = true; };
        if (!can('stock') || app.isSavedBillReadOnly) return hideAll();
        const saved = savedBill();
        const rigId = multiRig() ? (saved ? billRigId(saved) : getCurrentRig()?.id || null) : null;
        const s = summary(rigId);
        const f = five(rigId);
        if (!s.tracking && !f.tracking) return hideAll();
        const st = app.state || {};
        const quotation = st.docType === 'QUOTATION';
        const snap = saved?.snapshot;
        const savedInvoice = snap?.docType === 'INVOICE';
        const savedUse = {
            pvc5: savedInvoice ? billQty(saved, KEY5) : 0,
            casing1: savedInvoice ? pipesUsed(saved).p1 : 0,
            casing2: savedInvoice ? pipesUsed(saved).p2 : 0
        };
        const all = typedBores(st).length ? app.lastResult || st : st; // several bores: the pipes of all of them
        const nowUse = { pvc5: num(all.pvc5Length), casing1: num(all.pvc7Length), casing2: num(all.pvc10Length) };
        for (const [key, line] of Object.entries(lines)) {
            const mine = key === 'pvc5' ? f : s;
            const r = !mine.tracking ? null : stockLineFor({
                balance: key === 'pvc5' ? f.balance : s[key].balance,
                savedUse: savedUse[key],
                nowUse: nowUse[key],
                quotation,
                drillOnly: (key === 'casing1' && st.pvc7Mode === 'drill') || !ourPipe(st, key),
                pipeFt: stockSettings(app.brand).pipeFt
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
