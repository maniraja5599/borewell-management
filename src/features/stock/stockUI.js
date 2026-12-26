// Casing pipe stock (Menu → Stock → "Casing pipes"), per rig:
//   stock of 7″ and 10″ in feet and pipes, low-stock warning, Purchase (pipe count × cost per pipe),
//   Opening stock, Adjustment (feet, minus for cut / damaged pieces), entries, bills that used pipe;
//   owner: pipe length, alert levels, cost per pipe, the drilling-only 7″ rate and its name.
// After a final bill is saved, a toast warns when that rig's casing is low. Also sets up the
// "With pipe / Drilling only" choice on the bill (casingMode.js). Maths: stockMath.js.
// Who: owner everything; managers their rigs; office staff with "stock". Only the owner deletes.
import { FEATURES } from '../../config/features.js';
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { isOwnerOrLocal, visibleRigs, getCurrentRig, can, lockedText, rigById } from '../../cloud/access.js';
import { billRigId, multiRig } from '../team/rigFilter.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { el, btn, field, input, openSheet, item, label, countBox } from '../../ui/sheet.js';
import { rigPick } from '../../ui/rigPick.js';
import { todayYmd } from '../workers/workersMath.js';
import { shortDate } from '../tools/toolsMath.js';
import { isMove } from './moveMath.js';
import { moveName, askDeleteMove } from './moveStore.js';
import { ourPipe } from '../../core/hired.js';
import { stockSummary, pipesUsed, lowStock, makeStockEntry, buyMarks, stockSettings, stockUsage, STOCK_TYPES } from './stockMath.js';
import { initCasingMode } from './casingMode.js';
import { initBillStockLines } from './billStockLine.js';
import { initBillStockHint } from './billStockHint.js';
import { fiveStock, fiveIsLow, lowFive, showsFive, NAME5 } from './pipe5.js';

export const readStock = () => storage.getList(STORAGE_KEYS.stock) || [];
const saveStock = (app, list) => (app?.saveToStorage ? app.saveToStorage(STORAGE_KEYS.stock, list) : (storage.setList(STORAGE_KEYS.stock, list), true));
const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
/** "19 Dec" this year, "19 Dec 2025" for another year. */
const dayText = (ymd) => { const t = shortDate(ymd); return t.endsWith(` ${todayYmd().slice(0, 4)}`) ? t.slice(0, -5) : t; };
const pipesText = (ft, pipeFt) => { const p = Math.floor(Math.max(0, ft) / pipeFt); return `${p} pipe${p === 1 ? '' : 's'}`; };
const names = (app) => ({ casing1: app.getCasing1ShortName?.() || '7"', casing2: app.getCasing2ShortName?.() || '10"' });

/** Rigs to show: none (single-user / one rig → company-wide), or each visible rig. */
function rigsToShow() {
    if (!multiRig()) return [{ id: null, name: '' }];
    return visibleRigs().map((r) => ({ id: r.id, name: r.name }));
}
const summaryFor = (app, rigId) => stockSummary({ entries: readStock(), bills: app.history || [], rigId, rigOf: billRigId });

export function initStockUI(app) {
    initCasingMode(app);
    initBillStockLines(app, { readStock, names }); // "Stock 340 → 280 ft" under the casing cards
    initBillStockHint(app, { names }); // "How many pipes are left?" for people who never counted
    // After a final bill is saved: warn when that rig's casing stock is low or negative.
    const origSaveBill = app.saveCurrentBillToHistory?.bind(app);
    if (!origSaveBill) return;
    app.saveCurrentBillToHistory = async (...args) => {
        const before = (app.history || []).length;
        const result = await origSaveBill(...args);
        try {
            const isNew = (app.history || []).length > before;
            const saved = isNew ? app.history?.[0] : (app.history || []).find((h) => h.id === app.loadedHistoryBillId);
            const snap = saved?.snapshot;
            const { p1, p2 } = pipesUsed(saved);
            const used = { casing1: p1 > 0, casing2: p2 > 0, pvc5: Number(snap?.pvc5Length) > 0 && ourPipe(saved, 'pvc5') };
            // Menu → Stock (3 Stock, Dec 2026) shows the stock again, so the message is back.
            if (FEATURES.pipeStock && can('stock') && snap?.docType === 'INVOICE' && (used.casing1 || used.casing2 || used.pvc5)) {
                const rigId = multiRig() ? billRigId(saved) : null;
                const warn = lowStock(summaryFor(app, rigId), stockSettings(app.brand).low).filter((w) => used[w.key]);
                const five = used.pvc5 && showsFive(app, readStock()) ? fiveIsLow(fiveStock({ entries: readStock(), bills: app.history || [], rigId, rigOf: billRigId }), lowFive(app.brand?.stockItemLow)) : null;
                if (five) warn.unshift(five);
                if (warn.length) {
                    const n = { ...names(app), pvc5: NAME5 };
                    const text = warn.map((w) => `${n[w.key]} ${w.negative ? `short by ${-w.balance} ft` : `only ${w.balance} ft left`}`).join(', ');
                    const where = rigId ? rigById(rigId)?.name : ''; // more rigs: whose pipes
                    setTimeout(() => app.showToast?.(`📦 ${where ? `${where} · ` : ''}Pipe stock: ${text}`), 1200);
                }
            }
        } catch (e) {
            console.warn('[stock]', e);
        }
        return result;
    };
}

export function openPipeStock(app, { rigId: startRig } = {}) {
    if (!can('stock')) { app?.showToast?.(lockedText('Pipe stock')); return; }
    const rigs = rigsToShow();
    // The rig picked in Stock opens here (15 Dec 2026 fix); else the bill's current rig.
    let rigId = rigs.some((r) => r.id === startRig) ? startRig : rigs.some((r) => r.id === getCurrentRig()?.id) ? getCurrentRig().id : rigs[0].id;
    let adding = null; // 'purchase' | 'opening' | 'adjust'
    const onChange = () => render();
    const sheet = openSheet({ title: 'Casing pipes', sub: '', ic: 'cylinder', onClose: () => window.removeEventListener('drillrig:stock-changed', onChange) });

    // first: pipes never counted on this rig — the only door is "Count pipes on the rig" (owner,
    // 19 Dec 2026: Purchase used to open an "Opening stock" form, confusing). Purchase shows after.
    // existing: ✏️ on a stock entry (owner, 19 Dec 2026) opens this same form filled in; saving
    // replaces that entry (same id), so the stock and the cloud copy change with it.
    function entryForm(type, { first = false, existing = null, onCancel = null } = {}) {
        const st = stockSettings(app.brand);
        const n = names(app);
        const uid = existing ? `e${String(existing.id).slice(-6)}` : type;
        const date = input(`psDate${uid}`, { type: 'date', value: existing?.date || todayYmd(), max: todayYmd() });
        const note = input(`psNote${uid}`, { type: 'text', maxlength: '200', value: existing?.note || '', placeholder: type === 'adjust' ? 'Reason (cut, damaged, returned)' : type === 'purchase' ? 'Supplier, bill no. (optional)' : 'Optional' });
        const err = el('p', { class: 'tt-msg', role: 'alert', hidden: true });
        const kids = first ? [el('div', { class: 'sh-open' }, [
            el('strong', { text: 'First, how many pipes are on the rig now?' }),
            el('small', { text: 'Count them once. Then purchases add to it and final bills take out by themselves.' })
        ])] : [];
        let a1;
        let a2;
        let cost1;
        let cost2;
        const total = el('strong', { class: 'ca-total' });
        if (type === 'adjust') {
            a1 = input(`psA1${uid}`, { type: 'number', inputmode: 'decimal', step: '1', 'data-pad': 'signed', placeholder: 'e.g. -8', value: existing ? String(existing.casing1Ft || '') : '' });
            a2 = input(`psA2${uid}`, { type: 'number', inputmode: 'decimal', step: '1', 'data-pad': 'signed', placeholder: '0', value: existing ? String(existing.casing2Ft || '') : '' });
            kids.push(el('p', { class: 'ca-note', text: 'In feet. A minus number takes pipe out (cut, damaged, returned).' }));
            kids.push(el('div', { class: 'tt-fields is-half' }, [field(a1.id, `${n.casing1} feet`, a1), field(a2.id, `${n.casing2} feet`, a2)]));
        } else {
            // one count box everywhere (owner, 19 Dec 2026): type the number, − / + beside it
            const pipesText = (c) => `pipe${c === 1 ? '' : 's'} · ${(c * st.pipeFt).toLocaleString('en-IN')} ft`;
            const what = type === 'purchase' ? 'BOUGHT' : 'ON THE RIG NOW';
            // Count again: starts at what the app has now; saving keeps the difference (an adjustment)
            const was = (key) => { const p = Number(existing?.[`${key}Pipes`]); return Number.isFinite(p) && existing[`${key}Pipes`] !== undefined ? p : Math.round((Number(existing?.[`${key}Ft`]) || 0) / (Number(existing?.pipeFt) || st.pipeFt)); };
            const nowPipes = (key) => (existing ? was(key) : type === 'count' ? Math.max(0, Math.floor(summaryFor(app, rigId)[key].balance / st.pipeFt)) : 0);
            if (type === 'count') kids.push(el('p', { class: 'ca-note', text: 'Count the pipes on the rig and type the real number. The difference is saved (cut, damaged, lost or found).' }));
            const b1 = countBox(`psA1${uid}`, { value: nowPipes('casing1'), max: 5000, after: pipesText, label: `${n.casing1} pipes`, onChange: () => show() });
            const b2 = countBox(`psA2${uid}`, { value: nowPipes('casing2'), max: 5000, after: pipesText, label: `${n.casing2} pipes`, onChange: () => show() });
            a1 = b1.input;
            a2 = b2.input;
            kids.push(el('div', { class: 'sh-lab', text: `${n.casing1} PIPES ${what}` }), b1.el, el('div', { class: 'sh-lab', text: `${n.casing2} PIPES ${what}` }), b2.el);
            if (type === 'purchase') {
                cost1 = input(`psC1${uid}`, { type: 'number', inputmode: 'numeric', min: '0', step: '1', placeholder: 'e.g. 2400', value: existing ? (existing.cost1 || '') : st.cost.casing1 || '' });
                cost2 = input(`psC2${uid}`, { type: 'number', inputmode: 'numeric', min: '0', step: '1', placeholder: 'e.g. 6500', value: existing ? (existing.cost2 || '') : st.cost.casing2 || '' });
                kids.push(el('div', { class: 'tt-fields is-half' }, [field(cost1.id, `${n.casing1} ₹ per pipe`, cost1), field(cost2.id, `${n.casing2} ₹ per pipe`, cost2)]));
            }
            kids.push(total);
        }
        const show = () => {
            if (type === 'adjust') return;
            const p1 = Math.max(0, Math.floor(Number(a1.value) || 0));
            const p2 = Math.max(0, Math.floor(Number(a2.value) || 0));
            const feet = `${(p1 * st.pipeFt).toLocaleString('en-IN')} ft + ${(p2 * st.pipeFt).toLocaleString('en-IN')} ft`;
            total.textContent = type === 'purchase' ? `${feet} · total ${inr(p1 * (Number(cost1.value) || 0) + p2 * (Number(cost2.value) || 0))}` : feet;
        };
        [a1, a2, cost1, cost2].filter(Boolean).forEach((x) => x.addEventListener('input', show));
        show();
        if (type === 'purchase' && !existing) {
            // a purchase cannot be dated before the counting started
            const since = summaryFor(app, rigId).since;
            if (since) { date.min = since; if (date.value < since) date.value = since; }
        }
        if (first) date.disabled = true; // the count is of today
        kids.push(el('div', { class: 'tt-fields is-half' }, [field(date.id, 'Date', date), field(note.id, 'Note', note)]), err);
        const saveIt = (zero = false) => {
            if (type === 'count') {
                const sum = summaryFor(app, rigId);
                const d1 = Math.round((Math.max(0, Math.floor(Number(a1.value) || 0)) * st.pipeFt - sum.casing1.balance) * 10) / 10;
                const d2 = Math.round((Math.max(0, Math.floor(Number(a2.value) || 0)) * st.pipeFt - sum.casing2.balance) * 10) / 10;
                if (!d1 && !d2) { err.hidden = false; err.textContent = 'The count is the same: nothing to change.'; return; }
                const r = makeStockEntry({ type: 'adjust', date: date.value, casing1Ft: d1, casing2Ft: d2, note: note.value || 'Counted again', rigId });
                if (r.error) { err.hidden = false; err.textContent = r.error; return; }
                if (!saveStock(app, [r.entry, ...readStock()])) return;
                adding = null;
                sheet.say('Count saved. The difference is in the entries as an adjustment.', true);
                render();
                return;
            }
            const res = makeStockEntry(type === 'adjust'
                ? { type, date: date.value, casing1Ft: a1.value, casing2Ft: a2.value, note: note.value, rigId: existing ? existing.rigId : rigId }
                : { type, date: date.value, casing1Pipes: zero ? 0 : a1.value || 0, casing2Pipes: zero ? 0 : a2.value || 0, cost1: cost1?.value, cost2: cost2?.value, pipeFt: existing?.pipeFt || st.pipeFt, note: note.value, ...(existing ? buyMarks(existing) : {}), rigId: existing ? existing.rigId : rigId, zeroOk: zero || (existing && type === 'opening') });
            if (res.error) { err.hidden = false; err.textContent = first && !zero ? 'Count the pipes on the rig (or tap "No pipes on the rig now").' : res.error; return; }
            if (existing) {
                // keep the entry's id, rig and first-saved time: it is the same entry, changed
                const changed = { ...res.entry, id: existing.id, createdAt: existing.createdAt || res.entry.createdAt, editedAt: new Date().toISOString() };
                if (existing.rigId && !changed.rigId) changed.rigId = existing.rigId;
                if (!saveStock(app, readStock().map((x) => (x.id === existing.id ? changed : x)))) return;
                sheet.say(`${STOCK_TYPES[type]} changed.`, true);
                render();
                return;
            }
            if (!saveStock(app, [res.entry, ...readStock()])) return;
            adding = null;
            sheet.say(first ? `${zero ? 'Pipes start at 0' : 'Pipes counted'}. Purchases add to it; final bills take out by themselves.` : `${STOCK_TYPES[type]} saved${res.entry.amount ? ` · ${inr(res.entry.amount)}` : ''}.`, true);
            render();
        };
        return el('div', { class: 'tt-form' }, [...kids, el('div', { class: 'tt-acts is-two' }, [
            btn('Cancel', { onclick: () => { if (onCancel) { onCancel(); return; } adding = null; render(); } }),
            btn(existing ? 'Save changes' : first || type === 'count' || type === 'opening' ? 'Save the count' : type === 'purchase' ? 'Add purchase' : 'Save adjustment', {
                kind: 'pri', ic: first ? null : 'check', onclick: () => saveIt(false)
            })
        ]), first ? btn('No pipes on the rig now (start at 0)', { cls: 'sh-add sh-zero', onclick: () => saveIt(true) }) : null].filter(Boolean));
    }

    // Rows in short lines, pipes first (owner, 19 Dec 2026): nothing cut off at 360 px.
    function entryRow(e) {
        const n = names(app);
        const part = (key, ftKey, pipesKey) => {
            const f = Number(e[ftKey]) || 0;
            if (!f) return '';
            const pf = Number(e.pipeFt) || stockSettings(app.brand).pipeFt;
            // "Count again" saves feet only: show whole pipes too (−2 pipes · −40 ft)
            const p = Number(e[pipesKey]) || (e.type === 'adjust' && f % pf === 0 ? f / pf : 0);
            const sign = f > 0 && (e.type === 'adjust' || isMove(e)) ? '+' : '';
            return `${n[key]}: ${p ? `${sign}${p} pipe${Math.abs(p) === 1 ? '' : 's'} · ` : ''}${sign}${f.toLocaleString('en-IN')} ft`;
        };
        const counted = e.type === 'adjust' && e.note === 'Counted again';
        const kind = isMove(e) ? moveName(e) : e.type === 'opening' ? 'Opening count' : counted ? 'Count again' : (STOCK_TYPES[e.type] || e.type);
        return item({
            cls: 'ps-entry',
            avatar: el('span', { class: `tt-avatar is-tool ca-av is-${e.type === 'adjust' ? 'handover' : e.type === 'purchase' ? 'in' : 'diesel'}`, 'aria-hidden': 'true' }, [icon(e.type === 'adjust' && !counted ? 'pencil' : e.type === 'purchase' ? 'shopping-cart' : 'cylinder')]),
            title: `${kind} · ${dayText(e.date)}`,
            subText: [part('casing1', 'casing1Ft', 'casing1Pipes'), part('casing2', 'casing2Ft', 'casing2Pipes'), e.amount ? `${inr(e.amount)}${e.payLater ? ' · pay later' : ''}` : '', e.billNo ? `Bill no. ${e.billNo}` : '', e.note && e.note !== 'Counted again' ? e.note : ''].filter(Boolean).join('\n'),
            icons: { what: 'stock entry', edit: Boolean(STOCK_TYPES[e.type]), del: isOwnerOrLocal() },
            bodyKids: () => [STOCK_TYPES[e.type] ? entryForm(e.type, { existing: e, onCancel: () => render() }) : null, isOwnerOrLocal() ? el('div', { class: 'tt-acts' }, [btn('Delete', {
                kind: 'danger', ic: 'trash-2',
                onclick: () => isMove(e) ? askDeleteMove(app, e, render) : app.confirmDeleteModal({
                    title: 'Delete this stock entry?',
                    subtitle: 'Only if it was added by mistake',
                    itemLabel: `${STOCK_TYPES[e.type] || e.type} · ${shortDate(e.date)}`,
                    message: `The stock changes at once. To record damaged pipes, add an Adjustment instead.${e.type === 'purchase' && e.amount ? ' If this purchase is in Expenses, delete it there too.' : ''}`,
                    confirmBtnLabel: 'Delete',
                    onConfirm: () => { saveStock(app, readStock().filter((x) => x.id !== e.id)); render(); }
                })
            })]) : null]
        });
    }

    function settingsFold() {
        const st = stockSettings(app.brand);
        const n = names(app);
        const pipeFt = input('psPipeFt', { type: 'number', inputmode: 'numeric', min: '1', step: '1', value: String(st.pipeFt) });
        const l1 = input('psL1', { type: 'number', inputmode: 'numeric', min: '0', step: '5', value: String(st.low.casing1) });
        const l2 = input('psL2', { type: 'number', inputmode: 'numeric', min: '0', step: '5', value: String(st.low.casing2) });
        const c1 = input('psCost1', { type: 'number', inputmode: 'numeric', min: '0', step: '1', value: st.cost.casing1 || '' , placeholder: 'e.g. 2400' });
        const c2 = input('psCost2', { type: 'number', inputmode: 'numeric', min: '0', step: '1', value: st.cost.casing2 || '', placeholder: 'e.g. 6500' });
        const dr = input('psDrillRate', { type: 'number', inputmode: 'numeric', min: '1', step: '10', value: String(st.drillRate) });
        const dn = input('psDrillName', { type: 'text', maxlength: '40', value: st.drillName });
        return el('details', { class: 'tt-fold tt-card' }, [
            el('summary', {}, [el('span', { class: 'tt-tile is-grey' }, [icon('settings-2')]), el('span', { class: 'tt-fold-title', text: 'Pipe settings' }), el('span', { class: 'tt-chev', 'aria-hidden': 'true' }, [icon('chevron-right')])]),
            el('div', { class: 'tt-fold-body' }, [
                field('psPipeFt', 'One pipe is (feet)', pipeFt),
                el('div', { class: 'tt-fields is-half' }, [field('psL1', `Warn when ${n.casing1} is below (ft)`, l1), field('psL2', `Warn when ${n.casing2} is below (ft)`, l2)]),
                el('div', { class: 'tt-fields is-half' }, [field('psCost1', `${n.casing1} ₹ per pipe`, c1), field('psCost2', `${n.casing2} ₹ per pipe`, c2)]),
                el('span', { class: 'tt-mini', text: `${n.casing1} casing without pipe (drilling only)` }),
                el('div', { class: 'tt-fields is-half' }, [field('psDrillRate', '₹ per ft', dr), field('psDrillName', 'Name on the bill', dn)]),
                el('small', { class: 'tt-hint', text: 'For a dry bore where the pipe is pulled out: choose "Drilling only" on the bill.' }),
                btn('Save settings', {
                    kind: 'pri', ic: 'check',
                    onclick: () => {
                        const pos = (v, d) => (Number(v) > 0 ? Math.round(Number(v)) : d);
                        const zero = (v) => Math.max(0, Math.round(Number(v) || 0));
                        Object.assign(app.brand, {
                            pipeLengthFt: pos(pipeFt.value, 20),
                            lowStockCasing1Ft: zero(l1.value), lowStockCasing2Ft: zero(l2.value),
                            pipeCost1: zero(c1.value), pipeCost2: zero(c2.value),
                            casing7DrillRate: pos(dr.value, 200), casing7DrillName: String(dn.value || '').trim().slice(0, 40) || 'Re-cutting charge'
                        });
                        app.saveToStorage(STORAGE_KEYS.brand, app.brand);
                        sheet.say('Pipe settings saved.', true);
                        render();
                    }
                })
            ])
        ]);
    }

    function render() {
        const n = names(app);
        const st = stockSettings(app.brand);
        const s = summaryFor(app, rigId);
        const warn = lowStock(s, st.low);
        const rigName = rigs.find((r) => r.id === rigId)?.name;
        sheet.setSub(`${rigName ? `${rigName} · ` : ''}${s.tracking ? `${n.casing1}: ${pipesText(s.casing1.balance, st.pipeFt)} · ${n.casing2}: ${pipesText(s.casing2.balance, st.pipeFt)}` : 'Not started yet'}`);
        const box = (key) => {
            const w = warn.find((x) => x.key === key);
            return el('div', { class: `ps-box${w ? (w.negative ? ' is-neg' : ' is-low') : ''}` }, [
                el('small', { text: n[key] }),
                // pipes big, ft small: the same as the Stock card (owner, 19 Dec 2026)
                el('strong', { text: s.tracking ? pipesText(s[key].balance, st.pipeFt) : '—' }),
                el('span', { text: s.tracking ? `${s[key].balance.toLocaleString('en-IN')} ft` : 'not tracked' }),
                s.tracking ? el('em', { text: `Came in ${s[key].in.toLocaleString('en-IN')} ft · used ${s[key].used.toLocaleString('en-IN')} ft` }) : null
            ]);
        };
        const usage = s.tracking ? stockUsage({ bills: app.history || [], since: s.since, rigId, rigOf: billRigId, limit: 15 }) : [];
        // each button says when to use it (owner, 19 Dec 2026: Count again vs Adjustment)
        const acts = (key, text, ic, hint) => el('button', { type: 'button', class: `tt-btn ps-act ${adding === key || key === 'purchase' ? 'is-pri' : 'is-soft'}`, 'aria-pressed': String(adding === key), onclick: () => { if (key === 'purchase') { app.openPurchase?.({ rigId, tab: 'pipes' }); return; } adding = adding === key ? null : key; render(); } }, [
            icon(ic), el('span', { class: 'ps-act-txt' }, [el('span', { class: 'ps-act-t', text }), el('small', { text: hint })])
        ]);
        sheet.body.replaceChildren(...[
            rigs.length > 1 ? rigPick('psRig', rigs.map((r) => ({ key: r.id, label: r.name })), rigId, (v) => { rigId = v; adding = null; render(); }) : null,
            el('div', { class: 'tt-card ps-stock' }, [
                el('div', { class: 'ps-boxes' }, [box('casing1'), box('casing2')]),
                ...warn.map((w) => el('p', { class: 'wk-warn' }, [icon('triangle-alert'), el('span', { text: w.negative ? `${n[w.key]}: bills used ${-w.balance} ft more than you have. Add the purchase or opening stock.` : `${n[w.key]} is low: ${w.balance} ft left (alert below ${w.limit} ft).` })])),
                el('p', { class: 'ca-note', text: s.tracking
                    ? `Goes down by itself when a final bill with pipe is saved (from ${shortDate(s.since)}). "Drilling only" bills and quotations do not use pipe.`
                    : 'Start with your opening stock: the pipes on the rig today. Final bills from that day on take pipe out by themselves.' })
            ]),
            // never counted: one door, "Count pipes on the rig"; then Purchase, Count again, Adjustment
            !s.tracking
                ? (adding ? null : btn('Count pipes on the rig', { kind: 'pri', ic: 'cylinder', cls: 'tt-wide ps-count', onclick: () => { adding = 'opening'; render(); } }))
                : el('div', { class: 'ps-acts is-change' }, [
                    acts('purchase', 'Purchase', 'shopping-cart', 'Bought new pipes'),
                    acts('count', 'Count again', 'cylinder', 'You counted the pipes on the rig'),
                    acts('adjust', 'Adjustment', 'pencil', 'Pipe cut, damaged, given or returned')
                ]),
            adding ? el('div', { class: 'tt-card' }, [
                el('div', { class: 'tt-form-head' }, [el('strong', { text: adding === 'count' ? 'Count again' : adding === 'opening' ? 'Count pipes on the rig' : STOCK_TYPES[adding] })]),
                adding === 'opening' && !s.tracking ? entryForm('opening', { first: true }) : entryForm(adding)
            ]) : null,
            s.entries.length ? label('Stock entries', s.entries.length) : null,
            s.entries.length ? el('div', { class: 'tt-card' }, [el('div', { class: 'tt-list' }, s.entries.slice(0, 40).map(entryRow))]) : null,
            usage.length ? label('Used on bills', usage.length) : null,
            usage.length ? el('div', { class: 'tt-card' }, [el('ol', { class: 'tl-mm' }, usage.map((u) => el('li', {}, [
                el('span', { text: `${shortDate(u.day)} · #${u.billNo} ${u.custName}`.trim() }),
                el('strong', { text: [u.casing1 ? `${n.casing1} ${u.casing1} ft` : '', u.casing2 ? `${n.casing2} ${u.casing2} ft` : ''].filter(Boolean).join(' · ') })
            ])))]) : null,
            isOwnerOrLocal() ? settingsFold() : null
        ].filter(Boolean));
        paintIcons();
    }

    window.addEventListener('drillrig:stock-changed', onChange);
    render();
}
