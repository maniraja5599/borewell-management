// Bits & Hammers sheet, per rig: add a purchase (with price), see what is in use, mark one finished
// (worn out / cracked), sell finished ones as scrap. Owner: everything. Manager: their rigs.
// Office staff: with the "stock" tick. Only the owner deletes. Logic: toolsMath.js.
// 15 Dec 2026 (owner pick P1): new purchases are a purchase bill (buyBill.js); a Distributors tab
// (this year, due, Call / Pay / New purchase, price at each); brands as a best-value medal list.
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { can, isOwnerOrLocal, visibleRigs, getCurrentRig, lockedText, currentUser } from '../../cloud/access.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { svg3d } from '../../ui/icons3d.js';
import { el, btn, field, input, seg, openSheet, item, label, pill, rowIcons } from '../../ui/sheet.js';
import { todayYmd } from '../workers/workersMath.js';
import {
    TOOL_KINDS, TOOL_SIZES, NEW_BIT_MM, STATUS, toolLimits, makeTool, finishTool, sellTool, reuseTool,
    toolName, toolLine, toolSummary, knownBrands, shortDate
} from './toolsMath.js';
import { cachedToolUsage, lastMm } from '../work/workMath.js';
import { toolFeet, lifeInfo, brandStats } from './toolLife.js';
import { billRigId, multiRig } from '../team/rigFilter.js';
import { openBuyBill, dealersOf, canExpense } from './buyBill.js';
import { dealerYear, lastPrices, bestValue, initials, nameColor, TOOL_CAT, dealerPhone, setDealerPhone, linkedExpense, takeOffExpense } from './buyMath.js';
import { makeEntry, PAID_BY, LOCAL_HOLDER, categories } from '../cash/cashMath.js';
import { HAMMER_PARTS, addService, addSharpen, removeCare, feetSinceService, lastService } from './toolCare.js';

// Hammer service / bit sharpening cost goes to Expenses · Service (owner 5-B, 16 Dec 2026).
const SERVICE_CAT = { key: 'service', label: 'Service' };
const careDay = (ymd) => shortDate(ymd);

/**
 * "Serviced" (hammer) / "Sharpened" (bit): a small popup on top of Bits & Hammers. Saves the record on
 * the tool and, with the tick ON, the cost in Expenses · Service. onSaved() repaints the list.
 */
export function openCare(app, toolId, onSaved) {
    const t0 = readTools().find((x) => x.id === toolId);
    if (!t0) return null;
    const hammer = t0.tool === 'hammer';
    const today = todayYmd();
    const day = input('tcDay', { type: 'date', value: today, max: today, class: 'tt-input pp-date' });
    const cost = input('tcCost', { type: 'text', inputmode: 'decimal', placeholder: 'Optional', maxlength: '9' });
    const parts = new Set();
    const note = input('tcNote', { type: 'text', maxlength: '120', placeholder: hammer ? 'Other work, mechanic …' : 'Optional' });
    const partChips = hammer ? el('div', { class: 'tt-chips un-chips', role: 'group' }, HAMMER_PARTS.map((o) => {
        const c = el('input', { type: 'checkbox', name: 'tcPart', value: o });
        c.addEventListener('change', () => { if (c.checked) parts.add(o); else parts.delete(o); });
        return el('label', { class: 'tt-chip' }, [c, el('span', { text: o })]);
    })) : null;
    // Bit: size after sharpening, − / + 0.5 mm from its size now.
    let mm = hammer ? null : (lastMm(t0, cachedToolUsage(app.history, app._bigListVersion || 0)) ?? NEW_BIT_MM['6.5']);
    const mmIn = hammer ? null : input('tcMm', { type: 'number', inputmode: 'decimal', step: '0.5', min: '100', max: '300', value: String(mm), class: 'tt-input wkp-num wkp-mm' });
    const mmBox = hammer ? null : el('div', { class: 'wkp-mmbox' }, [
        el('button', { type: 'button', class: 'wkp-step', 'aria-label': 'Minus 0.5 mm', onclick: () => { mm = Math.round((Number(mmIn.value) || mm) * 2 - 1) / 2; mmIn.value = String(mm); } }, [icon('minus')]),
        mmIn, el('span', { text: 'mm' }),
        el('button', { type: 'button', class: 'wkp-step', 'aria-label': 'Plus 0.5 mm', onclick: () => { mm = Math.round((Number(mmIn.value) || mm) * 2 + 1) / 2; mmIn.value = String(mm); } }, [icon('plus')])
    ]);
    let paidBy = 'cash';
    const tick = el('input', { type: 'checkbox', id: 'tcExp', checked: true });
    const expBox = canExpense() ? el('div', { class: 'tt-block pp-exp' }, [
        el('label', { class: 'pp-tick', for: 'tcExp' }, [tick, el('span', { text: 'Add the cost to Expenses · Service' })]),
        el('span', { class: 'tt-mini', text: 'Paid by' }),
        seg('tcPaid', PAID_BY, paidBy, (k) => { paidBy = k; })
    ]) : null;
    const sheet = openSheet({ title: hammer ? 'Hammer serviced' : 'Bit sharpened', sub: toolName(t0), ic: hammer ? 'wrench' : 'sparkles' });
    sheet.body.append(...[
        el('div', { class: 'tt-fields is-half' }, [field('tcDay', 'Date', day), field('tcCost', 'Cost (₹)', cost)]),
        hammer ? el('span', { class: 'tt-mini', text: 'What was done' }) : null,
        partChips,
        hammer ? field('tcNote', 'Other / note', note) : null,
        hammer ? null : el('div', { class: 'tt-block' }, [el('span', { class: 'tt-mini', text: 'Size after sharpening' }), mmBox, el('p', { class: 'tt-hint', text: 'The next Work details starts the bit from this size.' })]),
        expBox,
        el('div', { class: 'un-foot' }, [
            btn('Cancel', { ic: 'x', onclick: () => sheet.close() }),
            btn('Save', {
                kind: 'pri', ic: 'check',
                onclick: () => {
                    const t = readTools().find((x) => x.id === toolId);
                    if (!t) { sheet.close(); return; }
                    const res = hammer ? addService(t, { date: day.value, parts: [...parts], note: note.value, cost: cost.value })
                        : addSharpen(t, { date: day.value, mmAfter: mmIn.value, cost: cost.value });
                    if (res.error) { sheet.say(res.error); return; }
                    let entry = null;
                    if (res.record.cost > 0 && expBox && tick.checked) {
                        const what = hammer ? ['Hammer service', toolName(t), [...res.record.parts, res.record.note].filter(Boolean).join(', ')] : ['Bit sharpening', toolName(t), `${res.record.mmAfter} mm`];
                        const e = makeEntry({
                            type: 'expense', category: SERVICE_CAT.key, amount: res.record.cost, paidBy, date: res.record.date,
                            note: what.filter(Boolean).join(' · '), rigId: t.rigId && t.rigId !== LOCAL_RIG ? t.rigId : null
                        }, { me: currentUser() || LOCAL_HOLDER, cats: [...categories(app?.brand), SERVICE_CAT] });
                        if (e.error) { sheet.say(e.error); return; }
                        entry = e.entry;
                        res.tool[hammer ? 'services' : 'sharpens'] = res.tool[hammer ? 'services' : 'sharpens'].map((x) => (x.id === res.record.id ? { ...x, cashId: entry.id } : x));
                    }
                    if (!saveTools(app, readTools().map((x) => (x.id === t.id ? res.tool : x)))) return;
                    let expOk = true;
                    if (entry) expOk = app?.saveToStorage ? app.saveToStorage(STORAGE_KEYS.cash, [entry, ...(storage.getList(STORAGE_KEYS.cash) || [])]) : true;
                    sheet.close();
                    app?.showToast?.(`${hammer ? '🔧 Service saved' : '✅ Sharpening saved'}${!expOk ? ' · ⚠️ the expense was NOT saved (storage full): add it in Expenses' : entry ? ` · ${inr(entry.amount)} in Expenses` : ''}`);
                    onSaved?.();
                }
            })
        ])
    ].filter(Boolean));
    paintIcons();
    return sheet;
}

export const readTools = () => storage.getList(STORAGE_KEYS.tools) || [];

export function saveTools(app, list) {
    const ok = app?.saveToStorage ? app.saveToStorage(STORAGE_KEYS.tools, list) : (storage.setList(STORAGE_KEYS.tools, list), true);
    // the Bills "near the end" card listens (the open sheet re-renders itself)
    if (ok) setTimeout(() => window.dispatchEvent(new CustomEvent('drillrig:tool-saved')), 0);
    return ok;
}

const LOCAL_RIG = 'local'; // single-user phone (no rigs from the cloud yet)
const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

export function openTools(app, { add = false, rigId: startRig } = {}) {
    if (!can('stock')) { app?.showToast?.(lockedText('Bits and hammers')); return; }
    const rigs = visibleRigs().length ? visibleRigs() : [{ id: LOCAL_RIG, name: '' }];
    // A rig asked for (Stock's rig chip, a bit's warning card) opens first (15 Dec 2026 fix).
    let rigId = rigs.some((r) => r.id === startRig) ? startRig : rigs.some((r) => r.id === getCurrentRig()?.id) ? getCurrentRig().id : rigs[0].id;
    let tab = 'active';
    let view = 'tools'; // 'tools' | 'dealers'
    let paying = null; // distributor whose Pay form is open
    let phoneFor = null; // distributor whose phone the owner is typing
    const readCash = () => storage.getList(STORAGE_KEYS.cash) || [];

    function confirmDelete(t, withExpense) {
        app.confirmDeleteModal({
            title: 'Delete this purchase?',
            subtitle: 'Only if it was added by mistake',
            itemLabel: toolName(t),
            message: withExpense
                ? `${inr(t.price)} also comes off Expenses. Use "Mark finished" for a worn-out one. This cannot be undone.`
                : 'Use "Mark finished" for a worn-out one. Expenses stay as they are. This cannot be undone.',
            confirmBtnLabel: 'Delete',
            onConfirm: () => {
                if (withExpense) {
                    const cash = readCash();
                    const e = linkedExpense(cash, t);
                    if (e) {
                        const r = takeOffExpense(e, t.price);
                        const next = r.remove ? cash.filter((x) => x.id !== e.id) : cash.map((x) => (x.id === e.id ? r.entry : x));
                        if (!app.saveToStorage(STORAGE_KEYS.cash, next)) return;
                    }
                }
                saveTools(app, readTools().filter((x) => x.id !== t.id));
                sheet.say(`${toolName(t)} deleted${withExpense ? ` · ${inr(t.price)} off Expenses` : ''}.`, true);
                render();
            }
        });
    }

    const sheet = openSheet({ title: 'Bits & Hammers', sub: '', ic: 'hammer', onClose: () => window.removeEventListener('drillrig:tools-changed', render) });
    { const h = sheet.body.closest('.tt-sheet')?.querySelector('.tt-head .tt-tile.is-head'); if (h) { h.innerHTML = svg3d('hammer', 30); h.classList.add('is-3d'); } }

    function purchaseForm(existing, onDone) {
        const uid = existing ? existing.id.slice(-6) : 'new';
        let kind = existing?.tool || 'bit';
        let size = existing?.size || '6.5';
        const code = input(`tlCode${uid}`, { type: 'text', maxlength: '40', placeholder: 'e.g. KB-1023', value: existing?.code || '', autocapitalize: 'characters' });
        const brandList = `tlBrands${uid}`;
        const brand = input(`tlBrand${uid}`, { type: 'text', maxlength: '60', placeholder: 'e.g. Mission', value: existing?.brand || '', list: brandList });
        const brands = el('datalist', { id: brandList }, knownBrands(readTools()).map((b) => el('option', { value: b })));
        const mm = input(`tlMm${uid}`, { type: 'number', inputmode: 'decimal', min: '50', max: '400', step: '0.5', value: existing ? (existing.newMm ?? '') : NEW_BIT_MM['6.5'] });
        const price = input(`tlPrice${uid}`, { type: 'number', inputmode: 'numeric', min: '0', step: '1', placeholder: 'e.g. 9500', value: existing?.price ?? '' });
        const date = input(`tlDate${uid}`, { type: 'date', value: existing?.purchasedOn || todayYmd() });
        const note = input(`tlNote${uid}`, { type: 'text', maxlength: '200', placeholder: 'Optional (bill no.)', value: existing?.note || '' });
        const fromList = `tlFroms${uid}`;
        // A Pay-later item stays with its distributor: changing it would move the due away from
        // the payments already made (audit 15 Dec 2026).
        const fromLocked = Boolean(existing?.payLater && existing?.from);
        const from = input(`tlFrom${uid}`, { type: 'text', maxlength: '60', placeholder: 'Distributor', value: existing?.from || '', list: fromList, disabled: fromLocked });
        const froms = el('datalist', { id: fromList }, dealersOf(app).map((d) => el('option', { value: d })));
        // One ID box for both: "Bit ID" (needed) or "Hammer number" (optional).
        const codeField = field(`tlCode${uid}`, 'Bit ID', code, 'Letters and numbers written on the bit');
        const codeLabel = codeField.querySelector('label');
        const codeHint = codeField.querySelector('small');
        const mmField = field(`tlMm${uid}`, 'New size (mm)', mm);
        const sizeSeg = seg(`tlSize${uid}`, TOOL_SIZES, size, (v) => { size = v; });
        const sizeBlock = el('div', { class: 'tt-block' }, [el('span', { class: 'tt-mini', text: 'Hammer size' }), sizeSeg]);
        const showKind = () => {
            codeLabel.textContent = kind === 'bit' ? 'Bit ID' : 'Hammer number (optional)';
            code.placeholder = kind === 'bit' ? 'e.g. KB-1023' : 'If it has one';
            codeHint.hidden = kind !== 'bit';
            mmField.hidden = kind !== 'bit';
            sizeBlock.hidden = kind !== 'hammer'; // bits are 6.5″ only
            if (kind === 'bit') size = '6.5';
            if (kind === 'bit' && !existing && !mm.value && NEW_BIT_MM[size]) mm.value = NEW_BIT_MM[size];
        };
        const kindBlock = el('div', { class: 'tt-block' }, [codeField, mmField]);
        const err = el('p', { class: 'tt-msg', role: 'alert', hidden: true });
        const save = btn(existing ? 'Save' : 'Add', {
            kind: 'pri', ic: 'check',
            onclick: () => {
                const list = readTools();
                const res = makeTool({
                    tool: kind, size, code: code.value, brand: brand.value, newMm: kind === 'bit' ? mm.value : null,
                    price: price.value, purchasedOn: date.value, note: note.value, from: from.value, rigId
                }, { existing, tools: list });
                if (res.error) { err.hidden = false; err.textContent = res.error; return; }
                const next = existing ? list.map((t) => (t.id === existing.id ? res.tool : t)) : [res.tool, ...list];
                if (!saveTools(app, next)) return;
                onDone?.();
                sheet.say(`${toolName(res.tool)} ${existing ? 'saved' : 'added'}.`, true);
                render();
            }
        });
        showKind();
        return el('div', { class: 'tt-form' }, [
            existing ? null : seg(`tlKind${uid}`, TOOL_KINDS, kind, (v) => { kind = v; showKind(); }),
            sizeBlock,
            kindBlock,
            field(`tlBrand${uid}`, 'Brand (company)', brand), brands,
            field(`tlFrom${uid}`, 'Bought from', from, fromLocked ? 'Bought on Pay later: stays with this distributor.' : undefined), froms,
            el('div', { class: 'tt-fields is-half' }, [field(`tlPrice${uid}`, 'Price (₹)', price), field(`tlDate${uid}`, 'Bought on', date)]),
            field(`tlNote${uid}`, 'Note', note),
            err,
            el('div', { class: 'tt-acts' }, [save])
        ]);
    }

    function finishForm(t) {
        const date = input(`tlFin${t.id.slice(-6)}`, { type: 'date', value: todayYmd() });
        const reason = input(`tlWhy${t.id.slice(-6)}`, { type: 'text', maxlength: '120', placeholder: t.tool === 'bit' ? 'e.g. below 160 mm' : 'e.g. cracked' });
        return el('div', { class: 'tt-form is-inline' }, [
            el('div', { class: 'tt-fields is-half' }, [field(date.id, 'Finished on', date), field(reason.id, 'Why', reason)]),
            btn('Mark finished', {
                kind: 'pri', ic: 'flag',
                onclick: () => {
                    saveTools(app, readTools().map((x) => (x.id === t.id ? finishTool(x, { date: date.value, reason: reason.value }) : x)));
                    sheet.say(`${toolName(t)} moved to Finished.`, true);
                    render();
                }
            })
        ]);
    }

    function sellForm(t) {
        const amount = input(`tlAmt${t.id.slice(-6)}`, { type: 'number', inputmode: 'numeric', min: '0', placeholder: 'e.g. 1200' });
        const date = input(`tlSold${t.id.slice(-6)}`, { type: 'date', value: todayYmd() });
        const buyer = input(`tlBuyer${t.id.slice(-6)}`, { type: 'text', maxlength: '80', placeholder: 'Optional' });
        const err = el('p', { class: 'tt-msg', role: 'alert', hidden: true });
        return el('div', { class: 'tt-form is-inline' }, [
            el('div', { class: 'tt-fields is-half' }, [field(amount.id, 'Sold for (₹)', amount), field(date.id, 'Sold on', date)]),
            field(buyer.id, 'Sold to', buyer),
            err,
            btn('Sold as scrap', {
                kind: 'pri', ic: 'indian-rupee',
                onclick: () => {
                    const res = sellTool(t, { amount: amount.value, date: date.value, buyer: buyer.value });
                    if (res.error) { err.hidden = false; err.textContent = res.error; return; }
                    saveTools(app, readTools().map((x) => (x.id === t.id ? res.tool : x)));
                    sheet.say(`${toolName(t)} sold for ${inr(res.tool.soldAmount)}.`, true);
                    render();
                }
            })
        ]);
    }

    // Owner: when to warn (bit worn below X mm, hammer past X feet). Used by the work log next.
    function limitsFold() {
        const l = toolLimits(app.brand);
        const mm = input('tlLimMm', { type: 'number', inputmode: 'decimal', step: '0.5', min: '50', value: String(l.bitWarnMm) });
        const h65 = input('tlLimH65', { type: 'number', inputmode: 'numeric', step: '500', min: '100', value: String(l.hammerWarnFt['6.5']) });
        const h9 = input('tlLimH9', { type: 'number', inputmode: 'numeric', step: '500', min: '100', value: String(l.hammerWarnFt['9']) });
        const bl = input('tlLimBit', { type: 'number', inputmode: 'numeric', step: '100', min: '100', value: String(l.bitLifeFt) });
        const svc = input('tlLimSvc', { type: 'number', inputmode: 'numeric', step: '100', min: '100', placeholder: 'e.g. 2000', value: l.hammerServiceFt ? String(l.hammerServiceFt) : '' });
        const wp = input('tlLimPct', { type: 'number', inputmode: 'numeric', step: '5', min: '50', max: '100', value: String(l.warnPct) });
        return el('details', { class: 'tt-fold tt-card' }, [
            el('summary', {}, [el('span', { class: 'tt-tile is-grey' }, [icon('bell')]), el('span', { class: 'tt-fold-title', text: 'Life, service & warning' }), el('span', { class: 'tt-chev', 'aria-hidden': 'true' }, [icon('chevron-right')])]),
            el('div', { class: 'tt-fold-body' }, [
                el('div', { class: 'tt-fields is-half' }, [field('tlLimBit', 'Bit life (ft)', bl), field('tlLimPct', 'Warn at (% of life)', wp)]),
                el('div', { class: 'tt-fields is-half' }, [field('tlLimH65', '6.5″ hammer life (ft)', h65), field('tlLimH9', '9″ OB hammer life (ft)', h9)]),
                el('p', { class: 'tt-hint', text: 'After 2 finished of the same brand, its life is worked out from them.' }),
                field('tlLimMm', 'Warn when a bit is below (mm)', mm, 'New 6.5″ bit = 165 mm'),
                field('tlLimSvc', 'Service a hammer every (ft)', svc, 'Empty = no reminder. Feet come from the bills.'),
                btn('Save limits', {
                    kind: 'pri', ic: 'check',
                    onclick: () => {
                        const pos = (v, d) => (Number(v) > 0 ? Math.round(Number(v) * 2) / 2 : d);
                        app.brand.bitWarnMm = pos(mm.value, l.bitWarnMm);
                        app.brand.hammerWarnFt = { '6.5': Math.round(pos(h65.value, l.hammerWarnFt['6.5'])), '9': Math.round(pos(h9.value, l.hammerWarnFt['9'])) };
                        app.brand.bitLifeFt = Math.round(pos(bl.value, l.bitLifeFt));
                        { const v = Math.round(Number(svc.value)); if (v > 0) app.brand.hammerServiceFt = v; else delete app.brand.hammerServiceFt; }
                        setTimeout(() => window.dispatchEvent(new CustomEvent('drillrig:tool-saved')), 0); // Bills 🔔 cards
                        app.brand.warnPct = Math.min(100, Math.max(50, Math.round(pos(wp.value, l.warnPct))));
                        app.saveToStorage(STORAGE_KEYS.brand, app.brand);
                        sheet.say('Saved.', true); render();
                    }
                })
            ])
        ]);
    }

    let usage = {};
    let feet = {};
    let limits = toolLimits(app.brand);
    const info = (t) => lifeInfo(t, readTools(), feet, limits);

    /** Feet drilled, bores, latest mm (from the work details on bills). */
    function usageLine(t) {
        const x = info(t);
        const ftTxt = (n) => n.toLocaleString('en-IN');
        if (!x.used) return 'No bills on this rig since it was bought';
        const parts = (t.status || 'active') === 'active'
            ? [`${ftTxt(x.used)} of ${ftTxt(x.life)} ft`, `${x.bores} bore${x.bores === 1 ? '' : 's'}`]
            : [`${ftTxt(x.used)} ft`, x.perFt !== null ? `₹${x.perFt}/ft` : null];
        if (t.tool === 'bit') { const mm = lastMm(t, usage); if (mm !== null && usage[t.id]) parts.push(`now ${mm} mm`); }
        return parts.filter(Boolean).join(' · ');
    }
    const sameRig = (b, t) => t.rigId === LOCAL_RIG || !multiRig() || billRigId(b) === t.rigId;
    /** Hammer: services + due line + "Serviced"; bit: sharpenings + "Sharpened" (owner 5-B). */
    function careBlock(t) {
        const st = t.status || 'active';
        const hammer = t.tool === 'hammer';
        const recs = (hammer ? t.services : t.sharpens) || [];
        if (st !== 'active' && !recs.length) return null;
        const every = limits.hammerServiceFt;
        const since = hammer ? feetSinceService(t, app.history, { sameRig }) : 0;
        const last = hammer ? lastService(t) : null;
        const due = hammer && st === 'active' && every > 0 && since >= every;
        const recLine = (r) => el('li', {}, [
            el('span', { text: hammer ? `${careDay(r.date)} · ${[...(r.parts || []), r.note].filter(Boolean).join(', ') || 'Service'}` : `${careDay(r.date)} · → ${r.mmAfter} mm` }),
            el('strong', { text: r.cost ? inr(r.cost) : '' }),
            isOwnerOrLocal() ? rowIcons({ what: hammer ? 'service' : 'sharpening', onDelete: () => {
                saveTools(app, readTools().map((x) => (x.id === t.id ? removeCare(x, r.id) : x)));
                sheet.say(`Removed. ${r.cashId ? 'Its expense stays in Expenses: delete it there if needed.' : ''}`.trim(), true);
                render();
            } }) : null
        ]);
        return el('div', { class: 'tt-block tc-care' }, [
            hammer && st === 'active' ? el('p', { class: `tc-since${due ? ' is-due' : ''}` }, [
                el('span', { 'aria-hidden': 'true', text: '🔧' }),
                el('span', { text: due ? `Service due · ${since.toLocaleString('en-IN')} ft since ${last ? 'the last service' : 'it was bought'}`
                    : `${since.toLocaleString('en-IN')} ft since ${last ? `the last service (${careDay(last.date)})` : 'it was bought'}${every > 0 ? ` · service every ${every.toLocaleString('en-IN')} ft` : ''}` })
            ]) : null,
            recs.length ? el('span', { class: 'tt-mini', text: hammer ? 'Services' : 'Sharpened' }) : null,
            recs.length ? el('ol', { class: 'tl-mm tc-list' }, recs.slice().reverse().slice(0, 12).map(recLine)) : null,
            st === 'active' ? btn(hammer ? 'Serviced' : 'Sharpened', { kind: due ? 'pri' : undefined, ic: hammer ? 'wrench' : 'sparkles', cls: 'tt-wide', onclick: () => openCare(app, t.id, () => render()) }) : null
        ]);
    }

    // Life bar under the name (in use only).
    function lifeBar(t) {
        const x = info(t);
        const cls = x.pct >= 100 ? 'is-over' : x.warn ? 'is-warn' : 'is-ok';
        return el('span', { class: `tl-life ${cls}`, title: `${x.pct}% of life` }, [
            el('span', { class: 'tl-bar' }, [el('span', { class: 'tl-fill', style: `width:${Math.min(100, x.pct)}%` })]),
            el('b', { text: `${x.pct}%` })
        ]);
    }

    function row(t) {
        const st = t.status || 'active';
        const u = usage[t.id];
        const named = { ...t, firstUsedOn: u?.firstUsedOn || t.firstUsedOn };
        const x = info(t);
        const warn = st === 'active' && x.warn ? (x.pct >= 100 ? `Past its life (${x.pct}%)` : `${x.pct}% of its life · about ${x.left.toLocaleString('en-IN')} ft left`) : null;
        const extra = st === 'finished' ? `Finished ${shortDate(t.finishedOn)}${t.finishReason ? ` · ${t.finishReason}` : ''}`
            : st === 'sold' ? `Sold ${shortDate(t.soldOn)} for ${inr(t.soldAmount)}${t.buyer ? ` · ${t.buyer}` : ''}` : '';
        const it = item({
            avatar: (() => { const sp = el('span', { class: `tt-avatar is-tool is-${t.tool} is-3d`, 'aria-hidden': 'true' }); sp.innerHTML = svg3d(t.tool === 'bit' ? 'drill' : 'hammer', 30); return sp; })(),
            title: toolName(named),
            subText: [usageLine(t), toolLine(t), extra].filter(Boolean).join(' · '),
            icons: { what: t.tool, edit: st === 'active', del: isOwnerOrLocal() },
            pill: warn ? pill('Change soon', 'is-warn') : (t.tool === 'hammer' && st === 'active' && limits.hammerServiceFt > 0 && feetSinceService(t, app.history, { sameRig }) >= limits.hammerServiceFt) ? pill('Service due', 'is-warn') : pill(st === 'active' ? (t.tool === 'bit' ? 'Bit' : 'Hammer') : STATUS[st], st === 'active' ? 'is-ok' : st === 'sold' ? 'is-muted' : 'is-warn'),
            bodyKids: () => [
                warn ? el('p', { class: 'wk-warn' }, [icon('triangle-alert'), el('span', { text: `${warn}. Keep a new ${t.tool} ready.` })]) : null,
                x.learned ? el('p', { class: 'tt-hint', text: `Life ${x.life.toLocaleString('en-IN')} ft: the average of ${x.learned} finished ${t.brand || ''} ${t.tool}s.` }) : null,
                t.tool === 'bit' && u?.mm?.length ? el('div', { class: 'tt-block' }, [
                    el('span', { class: 'tt-mini', text: 'Size before each bore' }),
                    el('ol', { class: 'tl-mm' }, u.mm.slice(-12).reverse().map((m) => el('li', {}, [el('span', { text: `${shortDate(m.day)} · #${m.billNo || ''}` }), el('strong', { text: `${m.mm} mm` })])))
                ]) : null,
                careBlock(t),
                st === 'active' ? purchaseForm(t) : null,
                st === 'active' ? finishForm(t) : null,
                st === 'finished' ? sellForm(t) : null,
                el('div', { class: 'tt-acts' }, [
                    st !== 'active' ? btn('Back in use', {
                        ic: 'rotate-ccw',
                        onclick: () => { saveTools(app, readTools().map((x) => (x.id === t.id ? reuseTool(x) : x))); render(); }
                    }) : null,
                    isOwnerOrLocal() ? btn('Delete', {
                        kind: 'danger', ic: 'trash-2',
                        onclick: (ev) => {
                            // In a Paid-now bill? Ask first, right here in the open row: with the expense, or only here (owner Q5).
                            if (!(linkedExpense(readCash(), t) && Number(t.price) > 0)) { confirmDelete(t, false); return; }
                            const delBtn = ev.currentTarget;
                            const body = delBtn.closest('.tt-item-body');
                            if (!body || body.querySelector('.tl-delask')) return;
                            const e = linkedExpense(readCash(), t);
                            const ask = el('div', { class: 'tt-card tl-delask' }, [
                                el('p', { text: `${inr(t.price)} of this went to Expenses${e?.note ? ` (${e.note})` : ''}. Delete it from Expenses too?` }),
                                el('div', { class: 'tt-acts is-two' }, [
                                    btn('Only here', { onclick: () => confirmDelete(t, false) }),
                                    btn('Delete with expense', { kind: 'danger', ic: 'trash-2', onclick: () => confirmDelete(t, true) })
                                ]),
                                btn('Cancel', { cls: 'tt-wide', onclick: () => { ask.remove(); delBtn.hidden = false; } })
                            ]);
                            delBtn.hidden = true;
                            body.append(ask);
                            paintIcons();
                        }
                    }) : null
                ])
            ]
        });
        if (st === 'active') it.querySelector('.tt-row-main')?.append(lifeBar(t));
        return it;
    }

    // Best value (owner pick B): brands from finished ones, lowest ₹ per foot first, with medals
    // and the distributor that sells that brand cheapest.
    function bestValueCard() {
        const all = readTools();
        const blocks = [['bit', '6.5', '6.5″ bits'], ['hammer', '6.5', '6.5″ hammers'], ['hammer', '9', '9″ OB hammers']]
            .map(([k, sz, title]) => [title, bestValue(brandStats(all, feet, k, sz), all, k, sz)]).filter(([, rows]) => rows.length);
        if (!blocks.length) return null;
        const medal = ['🥇', '🥈', '🥉'];
        return el('div', { class: 'tt-card tl-best' }, [
            el('div', { class: 'tt-form-head' }, [el('strong', { text: 'Best value' })]),
            el('p', { class: 'tt-hint', text: 'From finished ones: feet drilled and ₹ per foot.' }),
            ...blocks.map(([title, rows]) => el('div', { class: 'tl-best-b' }, [
                el('div', { class: 'tl-best-h', text: title }),
                ...rows.map((r, i) => el('div', { class: 'tl-best-r' }, [
                    el('span', { class: 'tl-medal', 'aria-hidden': 'true', text: medal[i] || '' }),
                    el('span', { class: 'tl-best-t' }, [
                        el('b', { text: r.brand }),
                        el('small', { text: [`${r.avgFt.toLocaleString('en-IN')} ft avg`, `${r.n} finished`, r.cheapest ? `cheapest at ${r.cheapest}` : null].filter(Boolean).join(' · ') })
                    ]),
                    r.perFt !== null ? pill(`₹${r.perFt}/ft`, i === 0 ? 'is-ok' : i === rows.length - 1 && rows.length > 2 ? 'is-bad' : 'is-warn') : pill('no price', 'is-muted')
                ]))
            ]))
        ]);
    }

    // ---- Distributors tab
    function savePhone(name, phone) {
        const r = setDealerPhone(readTools(), name, phone);
        if (r.error) { sheet.say(r.error); return false; }
        return saveTools(app, r.tools);
    }
    const phoneOf = (name) => dealerPhone(readTools(), name);

    function payForm(name, due) {
        const amt = input('tlPayAmt', { type: 'number', inputmode: 'numeric', min: '1', step: '1', value: String(due), 'aria-label': 'Amount paid' });
        const date = input('tlPayDate', { type: 'date', value: todayYmd(), max: todayYmd(), 'aria-label': 'Paid on' });
        let by = 'cash';
        const chips = el('div', { class: 'sh-chips is-wrap' });
        const paintChips = () => chips.replaceChildren(...PAID_BY.map((p) => el('button', { type: 'button', class: `sh-chip${p.key === by ? ' is-dark' : ''}`, text: p.label, onclick: () => { by = p.key; paintChips(); } })));
        paintChips();
        return el('div', { class: 'tt-form is-inline' }, [
            el('div', { class: 'tt-fields is-half' }, [field('tlPayAmt', 'Paid (₹)', amt), field('tlPayDate', 'Paid on', date)]),
            chips,
            el('div', { class: 'tt-acts is-two' }, [
                btn('Cancel', { onclick: () => { paying = null; render(); } }),
                btn('Save payment', {
                    kind: 'pri', ic: 'check',
                    onclick: () => {
                        if (Number(amt.value) > due) { sheet.say(`That is more than the due (${inr(due)}).`); return; }
                        // The payment goes to a rig, never "no rig" (= Office: the server refuses that from a
                        // manager, and rig profit would miss it): the rig of this distributor's latest Pay-later
                        // purchase that this person can see, else the rig open here.
                        const key = name.trim().toLowerCase();
                        const owed = readTools().filter((t) => t?.payLater && String(t.from || '').trim().toLowerCase() === key && visibleRigs().some((r) => r.id === t.rigId))
                            .sort((a, b) => String(b.purchasedOn || '').localeCompare(String(a.purchasedOn || '')));
                        const payRig = owed[0]?.rigId || rigId;
                        const e = makeEntry({ type: 'expense', category: TOOL_CAT.key, amount: amt.value, paidBy: by, date: date.value, note: `Due paid · ${name}`, rigId: payRig === LOCAL_RIG ? null : payRig },
                            { me: currentUser() || LOCAL_HOLDER, cats: [...categories(app.brand), TOOL_CAT] });
                        if (e.error) { sheet.say(e.error); return; }
                        if (!app.saveToStorage(STORAGE_KEYS.cash, [{ ...e.entry, dealer: name, dealerPay: true }, ...(storage.getList(STORAGE_KEYS.cash) || [])])) return;
                        paying = null;
                        sheet.say(`${inr(e.entry.amount)} paid to ${name}. In Expenses.`, true);
                        render();
                    }
                })
            ])
        ]);
    }

    function dealersView() {
        const names = dealersOf(app);
        const tools = readTools();
        const cash = storage.getList(STORAGE_KEYS.cash) || [];
        const money = canExpense();
        if (!names.length) {
            return [el('p', { class: 'tt-empty', text: 'No distributors yet. Tap Add purchase and choose who you bought from.' })];
        }
        const cards = names.map((name) => {
            const y = dealerYear(name, { tools, cash });
            const phone = phoneOf(name);
            const line = [y.bits ? `${y.bits} bit${y.bits === 1 ? '' : 's'}` : null, y.hammers ? `${y.hammers} hammer${y.hammers === 1 ? '' : 's'}` : null].filter(Boolean).join(' · ');
            return el('div', { class: 'tt-card tl-dl' }, [
                el('div', { class: 'tl-dl-h' }, [
                    el('span', { class: 'bb-ini', style: `background:${nameColor(name)}`, text: initials(name) }),
                    el('span', { class: 'tl-dl-t' }, [el('b', { text: name }), el('small', { text: `This year: ${line || 'nothing'}${money && y.total ? ` · ${inr(y.total)}` : ''}` })]),
                    money ? (y.due > 0 ? pill(`Due ${inr(y.due)}`, 'is-warn') : pill('No due', 'is-ok')) : null
                ]),
                el('div', { class: 'tl-dl-acts' }, [
                    phone ? el('a', { class: 'tt-btn', href: `tel:${phone}` }, [icon('phone'), el('span', { text: 'Call' })])
                        : btn('Phone', { ic: 'phone', onclick: () => { phoneFor = name; render(); } }),
                    phone ? el('button', { type: 'button', class: 'tt-btn tl-dl-edit', 'aria-label': `Change ${name} phone`, onclick: () => { phoneFor = name; render(); } }, [icon('pencil')]) : null,
                    money && y.due > 0 ? btn('Pay', { ic: 'indian-rupee', onclick: () => { paying = name; render(); } }) : null,
                    btn('New purchase', { kind: 'pri', ic: 'plus', onclick: () => openBuyBill(app, { rigId, dealer: name, feet, onSaved: render }) })
                ]),
                phoneFor === name ? (() => {
                    const ph = input('tlDlPhone', { type: 'tel', inputmode: 'tel', maxlength: '15', placeholder: '10-digit mobile', value: phone, 'aria-label': `${name} phone` });
                    return el('div', { class: 'tt-form is-inline' }, [field('tlDlPhone', `${name} phone`, ph), el('div', { class: 'tt-acts is-two' }, [
                        btn('Cancel', { onclick: () => { phoneFor = null; render(); } }),
                        btn('Save', { kind: 'pri', ic: 'check', onclick: () => { if (!savePhone(name, ph.value)) return; phoneFor = null; sheet.say(''); render(); } })
                    ])]);
                })() : null,
                paying === name ? payForm(name, y.due) : null
            ]);
        });
        // Price at each distributor, per brand (bits first)
        const priceCards = [];
        for (const [kind, size, what] of [['bit', '6.5', 'bit'], ['hammer', '6.5', '6.5″ hammer'], ['hammer', '9', '9″ OB hammer']]) {
            for (const b of knownBrands(tools, kind)) {
                const rows = lastPrices(tools, { kind, size, brand: b }).filter((r) => r.dealer);
                if (rows.length < 2) continue;
                const max = Math.max(...rows.map((r) => r.price));
                priceCards.push(el('div', { class: 'tt-card tl-pr' }, [
                    el('div', { class: 'tt-form-head' }, [el('strong', { text: `${b} ${what} — price at each` })]),
                    ...rows.map((r, i) => el('div', { class: 'tl-pr-r' }, [
                        el('span', { class: 'tl-pr-n', text: r.dealer }),
                        el('span', { class: 'tl-pr-bar' }, [el('i', { class: i === 0 ? 'is-best' : '', style: `width:${Math.max(8, Math.round((r.price / max) * 100))}%` })]),
                        el('b', { text: inr(r.price) }),
                        i === 0 ? el('span', { class: 'tl-pr-best', text: 'BEST' }) : el('span', { class: 'tl-pr-best is-blank' })
                    ]))
                ]));
            }
        }
        return [...cards, ...priceCards];
    }

    function render() {
        usage = cachedToolUsage(app.history, app._bigListVersion || 0);
        feet = toolFeet(readTools(), app.history, { sameRig: (b, t) => t.rigId === LOCAL_RIG || !multiRig() || billRigId(b) === t.rigId });
        limits = toolLimits(app.brand);
        const forRig = readTools().filter((t) => (rigId === LOCAL_RIG ? true : t.rigId === rigId));
        const s = toolSummary(forRig);
        const rigLabel = rigs.find((r) => r.id === rigId)?.name;
        sheet.setSub(`${rigLabel ? `${rigLabel} · ` : ''}${s.bitsInUse} bit${s.bitsInUse === 1 ? '' : 's'} and ${s.hammersInUse} hammer${s.hammersInUse === 1 ? '' : 's'} in use`);
        const list = forRig.filter((t) => (t.status || 'active') === tab)
            .sort((a, b) => String(b.purchasedOn || '').localeCompare(String(a.purchasedOn || '')));
        const tabs = [
            { key: 'active', label: `In use (${s.bitsInUse + s.hammersInUse})` },
            { key: 'finished', label: `Finished (${s.finished})` },
            { key: 'sold', label: `Sold (${s.sold})` }
        ];
        const bits = list.filter((t) => t.tool === 'bit');
        const hammers = list.filter((t) => t.tool === 'hammer');
        const top = [
            seg('tlView', [{ key: 'tools', label: 'Bits & hammers' }, { key: 'dealers', label: 'Distributors' }], view, (v) => { view = v; paying = null; phoneFor = null; sheet.say(''); render(); }),
            rigs.length > 1 && view === 'tools' ? seg('tlRig', rigs.map((r) => ({ key: r.id, label: r.name })), rigId, (v) => { rigId = v; render(); }) : null
        ];
        const addBtn = btn('Add purchase', { kind: 'pri', ic: 'plus', cls: 'tt-wide', onclick: () => openBuyBill(app, { rigId, feet, onSaved: render }) });
        sheet.body.replaceChildren(...(view === 'dealers' ? [...top, ...dealersView(), addBtn] : [
            ...top,
            el('div', { class: 'tt-card tt-stats' }, [
                el('div', {}, [el('small', { text: 'Bought this month' }), el('strong', { text: inr(s.boughtThisMonth) })]),
                el('div', {}, [el('small', { text: 'Scrap sold' }), el('strong', { text: inr(s.scrapTotal) })])
            ]),
            addBtn,
            seg('tlTab', tabs, tab, (v) => { tab = v; render(); }),
            bits.length ? label('Bits', bits.length) : null,
            bits.length ? el('div', { class: 'tt-card' }, [el('div', { class: 'tt-list' }, bits.map(row))]) : null,
            hammers.length ? label('Hammers', hammers.length) : null,
            hammers.length ? el('div', { class: 'tt-card' }, [el('div', { class: 'tt-list' }, hammers.map(row))]) : null,
            !list.length ? el('p', { class: 'tt-empty', text: tab === 'active' ? 'Nothing in use. Add the bits and hammers on this rig.' : tab === 'finished' ? 'No finished bits or hammers.' : 'Nothing sold as scrap yet.' }) : null,
            bestValueCard(),
            isOwnerOrLocal() ? limitsFold() : null
        ]).filter(Boolean));
        paintIcons();
    }

    window.addEventListener('drillrig:tools-changed', render);
    render();
    if (add) openBuyBill(app, { rigId, feet, onSaved: render });
}
