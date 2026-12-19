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
    toolName, toolLine, toolSummary, knownBrands, shortDate, BIT_PROBLEMS, WARN_MM_CHIPS, PAUSED,
    parkTool, sendToDealer, dealerAnswer, openDealer
} from './toolsMath.js';
import { cachedToolUsage, lastMm, bitHistory, toolPoints } from '../work/workMath.js';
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

/**
 * kind: 'bit' | 'hammer' = only that one (Stock has a Bits card and a Hammers card, owner 19 Dec 2026);
 * none = both (Rig work tile, old links).
 */
export function openTools(app, { add = false, rigId: startRig, kind: only = null } = {}) {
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

    const sheet = openSheet({ title: only === 'bit' ? 'Bits' : only === 'hammer' ? 'Hammers' : 'Bits & Hammers', sub: '', ic: only === 'bit' ? 'drill' : 'hammer', onClose: () => window.removeEventListener('drillrig:tools-changed', render) });
    { const h = sheet.body.closest('.tt-sheet')?.querySelector('.tt-head .tt-tile.is-head'); if (h) { h.innerHTML = svg3d(only === 'bit' ? 'drill' : 'hammer', 30); h.classList.add('is-3d'); } }

    function purchaseForm(existing, onDone) {
        const uid = existing ? existing.id.slice(-6) : 'new';
        let kind = existing?.tool || only || 'bit';
        let size = existing?.size || '6.5';
        const code = input(`tlCode${uid}`, { type: 'text', maxlength: '40', placeholder: 'e.g. KB-1023', value: existing?.code || '', autocapitalize: 'characters' });
        const brandList = `tlBrands${uid}`;
        const brand = input(`tlBrand${uid}`, { type: 'text', maxlength: '60', placeholder: 'e.g. Mission', value: existing?.brand || '', list: brandList });
        const brands = el('datalist', { id: brandList }, knownBrands(readTools()).map((b) => el('option', { value: b })));
        const mm = input(`tlMm${uid}`, { type: 'number', inputmode: 'decimal', min: '50', max: '400', step: '0.5', value: existing ? (existing.newMm ?? '') : toolLimits(app.brand).newBitMm });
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
            if (kind === 'bit' && !existing && !mm.value) mm.value = toolLimits(app.brand).newBitMm || NEW_BIT_MM[size];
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
            existing || only ? null : seg(`tlKind${uid}`, TOOL_KINDS, kind, (v) => { kind = v; showKind(); }),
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

    // ---- What happened to it (owner 19 Dec 2026). Bit: Send to dealer / Kept in godown / Life over /
    // Sold as scrap. Hammer: Kept in godown / Handed over to office / Life over / Sold as scrap.
    // Godown or office → only Life over / Sold as scrap here (Back to use is below).
    function actionForm(t) {
        const uid = t.id.slice(-6);
        const st = t.status || 'active';
        const bit = t.tool === 'bit';
        const opts = (st === 'active'
            ? (bit ? [['dealer', 'Send to dealer'], ['godown', 'Kept in godown'], ['life', 'Life over'], ['scrap', 'Sold as scrap']]
                : [['godown', 'Kept in godown'], ['office', 'Handed over to office'], ['life', 'Life over'], ['scrap', 'Sold as scrap']])
            : [...(bit ? [['dealer', 'Send to dealer']] : []), ['life', 'Life over'], ['scrap', 'Sold as scrap']]).map(([key, lbl]) => ({ key, label: lbl }));
        let pick = '';
        let problem = '';
        const box = el('div', { class: 'tt-block' });
        const err = el('p', { class: 'tt-msg', role: 'alert', hidden: true });
        const fail = (m) => { err.hidden = false; err.textContent = m; };
        const done = (tool, msg) => { if (!saveTools(app, readTools().map((x) => (x.id === t.id ? tool : x)))) return; sheet.say(msg, true); render(); };
        const date = input(`tlActDay${uid}`, { type: 'date', value: todayYmd(), max: todayYmd(), class: 'tt-input pp-date' });
        const paint = () => {
            err.hidden = true;
            const kids = [];
            if (pick === 'dealer') {
                const to = input(`tlDlTo${uid}`, { type: 'text', maxlength: '60', placeholder: 'Distributor', value: t.from || '', list: `tlDlList${uid}` });
                kids.push(el('span', { class: 'tt-mini', text: 'Problem' }),
                    seg(`tlProb${uid}`, BIT_PROBLEMS.map((x) => ({ key: x, label: x })), problem, (v) => { problem = v; }),
                    el('div', { class: 'tt-fields is-half' }, [field(to.id, 'Sent to', to), field(date.id, 'Sent on', date)]),
                    el('datalist', { id: `tlDlList${uid}` }, dealersOf(app).map((d) => el('option', { value: d }))),
                    el('p', { class: 'tt-hint', text: `Size when sent: ${lastMm(t, usage) ?? '—'} mm. It waits as Pending till the dealer answers.` }),
                    btn('Send to dealer', { kind: 'pri', ic: 'check', cls: 'tt-wide', onclick: () => {
                        const r = sendToDealer(t, { date: date.value, problem, to: to.value, mm: lastMm(t, usage) });
                        if (r.error) { fail(r.error); return; }
                        done(r.tool, `${toolName(t)} is at the dealer (Pending).`);
                    } }));
            } else if (pick === 'godown' || pick === 'office') {
                kids.push(field(date.id, pick === 'godown' ? 'Kept on' : 'Handed over on', date),
                    el('p', { class: 'tt-hint', text: 'It leaves the Work log list. “Back to use” brings it back.' }),
                    btn('Save', { kind: 'pri', ic: 'check', cls: 'tt-wide', onclick: () => done(parkTool(t, pick, { date: date.value }), `${toolName(t)}: ${STATUS[pick]}.`) }));
            } else if (pick === 'life') {
                const note = input(`tlWhy${uid}`, { type: 'text', maxlength: '120', placeholder: 'Optional' });
                kids.push(el('div', { class: 'tt-fields is-half' }, [field(date.id, 'Ended on', date), field(note.id, 'Note', note)]),
                    btn('Life over', { kind: 'pri', ic: 'flag', cls: 'tt-wide', onclick: () => done(finishTool(t, { date: date.value, reason: ['Life over', note.value.trim()].filter(Boolean).join(' · ') }), `${toolName(t)} ended.`) }));
            } else if (pick === 'scrap') {
                kids.push(sellForm(t));
            }
            box.replaceChildren(...kids);
            paintIcons();
        };
        return el('div', { class: 'tt-form is-inline' }, [
            el('span', { class: 'tt-mini', text: bit ? 'Bit action' : 'Hammer action' }),
            seg(`tlAct${uid}`, opts, pick, (v) => { pick = v; paint(); }),
            box, err
        ]);
    }

    // ---- At the dealer: what the dealer did (repaired / refund / not accepted).
    function dealerForm(t) {
        const uid = t.id.slice(-6);
        const rec = openDealer(t);
        if (!rec) return null;
        let kind = '';
        const amt = input(`tlDlAmt${uid}`, { type: 'text', inputmode: 'numeric', maxlength: '9', placeholder: '0' });
        const date = input(`tlDlDay${uid}`, { type: 'date', value: todayYmd(), max: todayYmd(), min: rec.sentOn, class: 'tt-input pp-date' });
        const amtField = field(amt.id, 'You paid (₹)', amt, 'More than ₹0 goes to Expenses · Service.');
        const err = el('p', { class: 'tt-msg', role: 'alert', hidden: true });
        const show = () => {
            amtField.hidden = !(kind === 'repaired' || kind === 'refund');
            amtField.querySelector('label').textContent = kind === 'refund' ? 'Refund (₹)' : 'You paid (₹)';
            const hint = amtField.querySelector('small'); if (hint) hint.textContent = kind === 'refund' ? 'Shows in Money as a refund. The bit’s price stays the same.' : 'More than ₹0 goes to Expenses · Service.';
        };
        const opts = [{ key: 'repaired', label: 'Repaired and given back' }, { key: 'refund', label: 'Refund money' }, { key: 'rejected', label: 'Not accepted' }];
        const f = el('div', { class: 'tt-form is-inline' }, [
            el('p', { class: 'tt-hint', text: `Pending · ${rec.problem} · sent to ${rec.to || 'dealer'} on ${shortDate(rec.sentOn)}${rec.mm ? ` · ${rec.mm} mm` : ''}` }),
            el('span', { class: 'tt-mini', text: 'Dealer answer' }),
            seg(`tlDlKind${uid}`, opts, kind, (v) => { kind = v; show(); }),
            el('div', { class: 'tt-fields is-half' }, [amtField, field(date.id, 'Date', date)]),
            err,
            btn('Save answer', { kind: 'pri', ic: 'check', cls: 'tt-wide', onclick: () => {
                const r = dealerAnswer(t, { kind, date: date.value, amount: amt.value });
                if (r.error) { err.hidden = false; err.textContent = r.error; return; }
                // Repaired and we paid: that cost is an expense (Service), like a hammer service.
                const paid = kind === 'repaired' ? Number(String(amt.value).replace(/[,₹\s]/g, '')) || 0 : 0;
                let entry = null;
                if (paid > 0 && canExpense()) {
                    const e = makeEntry({ type: 'expense', category: SERVICE_CAT.key, amount: paid, paidBy: 'cash', date: date.value,
                        note: ['Bit repair', toolName(t), rec.problem].join(' · '), rigId: t.rigId && t.rigId !== LOCAL_RIG ? t.rigId : null },
                    { me: currentUser() || LOCAL_HOLDER, cats: [...categories(app?.brand), SERVICE_CAT] });
                    if (!e.error) entry = e.entry;
                }
                if (!saveTools(app, readTools().map((x) => (x.id === t.id ? r.tool : x)))) return;
                if (entry) app.saveToStorage(STORAGE_KEYS.cash, [entry, ...(storage.getList(STORAGE_KEYS.cash) || [])]);
                sheet.say(kind === 'refund' ? `Refund ${inr(r.tool.dealerLog.at(-1).amount)} saved. ${toolName(t)} ended.` : kind === 'repaired' ? `${toolName(t)} is back in use${entry ? ` · ${inr(paid)} in Expenses` : ''}.` : `${toolName(t)} is back. End it if it cannot be used.`, true);
                render();
            } })
        ]);
        show();
        return f;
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

    // Owner: when to warn (19 Dec 2026): a bit at or below X mm (160 is not the end: some use till
    // 158 or 155), a hammer past X feet; the size a new bit starts at; hammer service every N ft.
    function limitsFold() {
        const l = toolLimits(app.brand);
        let warnMm = l.bitWarnMm;
        const mm = input('tlLimMm', { type: 'number', inputmode: 'decimal', step: '0.5', min: '50', value: String(l.bitWarnMm), 'aria-label': 'Bit warning size in mm' });
        const nb = input('tlLimNew', { type: 'number', inputmode: 'decimal', step: '0.5', min: '50', value: String(l.newBitMm) });
        const h65 = input('tlLimH65', { type: 'number', inputmode: 'numeric', step: '500', min: '100', value: String(l.hammerWarnFt['6.5']) });
        const h9 = input('tlLimH9', { type: 'number', inputmode: 'numeric', step: '500', min: '100', value: String(l.hammerWarnFt['9']) });
        const svc = input('tlLimSvc', { type: 'number', inputmode: 'numeric', step: '100', min: '100', placeholder: 'e.g. 2000', value: l.hammerServiceFt ? String(l.hammerServiceFt) : '' });
        const mmChips = seg('tlLimMmChip', [...WARN_MM_CHIPS.map((v) => ({ key: String(v), label: `${v} mm` })), { key: 'other', label: 'Other' }],
            WARN_MM_CHIPS.includes(l.bitWarnMm) ? String(l.bitWarnMm) : 'other', (v) => { if (v !== 'other') { warnMm = Number(v); mm.value = v; } mmBox.hidden = v !== 'other'; });
        const mmBox = field('tlLimMm', 'Warning size (mm)', mm);
        mmBox.hidden = WARN_MM_CHIPS.includes(l.bitWarnMm);
        const showBits = only !== 'hammer';
        const showHammers = only !== 'bit';
        return el('details', { class: 'tt-fold tt-card' }, [
            el('summary', {}, [el('span', { class: 'tt-tile is-grey' }, [icon('bell')]), el('span', { class: 'tt-fold-title', text: showBits && !showHammers ? 'Bit warning size' : showHammers && !showBits ? 'Hammer feet & service' : 'Warning & service' }), el('span', { class: 'tt-chev', 'aria-hidden': 'true' }, [icon('chevron-right')])]),
            el('div', { class: 'tt-fold-body' }, [
                showBits ? el('span', { class: 'tt-mini', text: 'Warn me when a bit is at' }) : null,
                showBits ? mmChips : null,
                showBits ? mmBox : null,
                showBits ? el('p', { class: 'tt-hint', text: 'Only a light warning. The bit stays in use till you end it.' }) : null,
                showBits ? field('tlLimNew', 'New bit size (mm)', nb, 'Can also be changed on each new bit.') : null,
                showHammers ? el('div', { class: 'tt-fields is-half' }, [field('tlLimH65', '6.5″ hammer: warn after (ft)', h65), field('tlLimH9', '9″ OB hammer: warn after (ft)', h9)]) : null,
                showHammers ? field('tlLimSvc', 'Service a hammer every (ft)', svc, 'Empty = no reminder. Feet come from the bills.') : null,
                btn('Save', {
                    kind: 'pri', ic: 'check',
                    onclick: () => {
                        const pos = (v, d) => (Number(v) > 0 ? Math.round(Number(v) * 2) / 2 : d);
                        if (!mmBox.hidden) warnMm = pos(mm.value, l.bitWarnMm);
                        app.brand.bitWarnMm = warnMm;
                        app.brand.newBitMm = pos(nb.value, l.newBitMm);
                        app.brand.hammerWarnFt = { '6.5': Math.round(pos(h65.value, l.hammerWarnFt['6.5'])), '9': Math.round(pos(h9.value, l.hammerWarnFt['9'])) };
                        { const v = Math.round(Number(svc.value)); if (v > 0) app.brand.hammerServiceFt = v; else delete app.brand.hammerServiceFt; }
                        setTimeout(() => window.dispatchEvent(new CustomEvent('drillrig:tool-saved')), 0); // Bills 🔔 cards
                        app.saveToStorage(STORAGE_KEYS.brand, app.brand);
                        sheet.say('Saved.', true); render();
                    }
                })
            ].filter(Boolean))
        ]);
    }

    let usage = {};
    let points = {};
    let feet = {};
    let limits = toolLimits(app.brand);
    const info = (t) => lifeInfo(t, readTools(), feet, limits);

    /** Feet drilled, bores, latest mm (from the work details on bills). */
    function usageLine(t) {
        const x = info(t);
        const ftTxt = (n) => n.toLocaleString('en-IN');
        const bit = t.tool === 'bit';
        const mmNow = bit ? lastMm(t, usage) : null;
        if (!x.used) return bit && mmNow !== null ? `${mmNow} mm · no points yet` : 'No bills on this rig since it was bought';
        const parts = (t.status || 'active') === 'active' && !bit
            ? [`${ftTxt(x.used)} of ${ftTxt(x.life)} ft`, `${x.bores} bore${x.bores === 1 ? '' : 's'}`]
            : [`${ftTxt(x.used)} ft`, bit ? `${x.bores} point${x.bores === 1 ? '' : 's'}` : null, (t.status || 'active') !== 'active' && x.perFt !== null ? `₹${x.perFt}/ft` : null];
        if (bit && mmNow !== null) parts.unshift(`${mmNow} mm`);
        return parts.filter(Boolean).join(' · ');
    }
    const sameRig = (b, t) => t.rigId === LOCAL_RIG || !multiRig() || billRigId(b) === t.rigId;
    /** Hammer: services + due line + "Serviced"; bit: sharpenings + "Sharpened" (owner 5-B). */
    function careBlock(t) {
        const st = t.status || 'active';
        const hammer = t.tool === 'hammer';
        if (!hammer) return null; // bits: no "Sharpened" (owner 19 Dec 2026); old sizes show in the history
        const recs = t.services || [];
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
        if (t.tool === 'bit') {
            // Size from new (165) down to the owner's warning size (160): full = at the warning size.
            const mm = lastMm(t, usage);
            const top = Number(t.newMm) || limits.newBitMm;
            const span = Math.max(0.5, top - limits.bitWarnMm);
            const pct = mm === null ? 0 : Math.max(0, Math.round(((top - mm) / span) * 100));
            const cls = mm !== null && mm <= limits.bitWarnMm ? 'is-over' : pct >= 70 ? 'is-warn' : 'is-ok';
            return el('span', { class: `tl-life ${cls}`, title: `${mm ?? '—'} mm · warning at ${limits.bitWarnMm} mm` }, [
                el('span', { class: 'tl-bar' }, [el('span', { class: 'tl-fill', style: `width:${Math.min(100, pct)}%` })]),
                el('b', { text: mm === null ? '—' : `${mm}` })
            ]);
        }
        const x = info(t);
        const cls = x.pct >= 100 ? 'is-over' : x.pct >= 85 ? 'is-warn' : 'is-ok';
        return el('span', { class: `tl-life ${cls}`, title: `${x.pct}% of life` }, [
            el('span', { class: 'tl-bar' }, [el('span', { class: 'tl-fill', style: `width:${Math.min(100, x.pct)}%` })]),
            el('b', { text: `${x.pct}%` })
        ]);
    }

    /** A bit's life, start to end: bought, each point (size and change), dealer visits. */
    function historyBlock(t) {
        const ev = bitHistory(t, points[t.id] || []);
        if (!ev.length) return null;
        const ch = (c) => (c === null || c === undefined ? '' : c === 0 ? ' · same size' : ` · ${c > 0 ? '+' : '−'}${Math.abs(c)} mm`);
        const line = (e) => {
            if (e.kind === 'bought') return [`Bought${e.day ? ` · ${shortDate(e.day)}` : ''}${e.price ? ` · ${inr(e.price)}` : ''}`, e.mm ? `${e.mm} mm` : ''];
            if (e.kind === 'point') return [`Point ${e.n} · #${e.billNo || ''} · ${e.ft.toLocaleString('en-IN')} ft · ${shortDate(e.day)}${ch(e.change)}`, e.mm !== null ? `${e.mm} mm` : ''];
            if (e.kind === 'size') return [`Size noted · ${shortDate(e.day)}`, `${e.mm} mm`];
            if (e.kind === 'sent') return [`Sent to dealer · ${e.problem}${e.to ? ` · ${e.to}` : ''} · ${shortDate(e.day)}`, e.mm ? `${e.mm} mm` : ''];
            if (e.kind === 'repaired') return [`Repaired, given back · ${shortDate(e.day)}`, e.amount ? inr(e.amount) : '₹0'];
            if (e.kind === 'refund') return [`Refund · ${shortDate(e.day)}`, inr(e.amount)];
            return [`Dealer said no · ${shortDate(e.day)}`, ''];
        };
        const rows = ev.slice(-30).map((e) => { const [a, b] = line(e); return el('li', { class: `tl-ev is-${e.kind}` }, [el('span', { text: a }), el('strong', { text: b })]); });
        return el('div', { class: 'tt-block' }, [el('span', { class: 'tt-mini', text: 'Start to end' }), el('ol', { class: 'tl-mm tl-hist' }, rows)]);
    }

    function row(t) {
        const st = t.status || 'active';
        const u = usage[t.id];
        const named = { ...t, firstUsedOn: u?.firstUsedOn || t.firstUsedOn };
        const x = info(t);
        const mmNow = t.tool === 'bit' ? lastMm(t, usage) : null;
        const bitLow = st === 'active' && mmNow !== null && mmNow <= limits.bitWarnMm;
        const warn = t.tool === 'bit' ? (bitLow ? `${mmNow} mm: at your warning size (${limits.bitWarnMm} mm). You can keep using it` : null)
            : st === 'active' && x.warn ? `Ran ${x.used.toLocaleString('en-IN')} ft: past ${x.life.toLocaleString('en-IN')} ft` : null;
        const dl = openDealer(t);
        const extra = st === 'finished' ? `Ended ${shortDate(t.finishedOn)}${t.finishReason ? ` · ${t.finishReason}` : ''}`
            : st === 'sold' ? `Sold ${shortDate(t.soldOn)} for ${inr(t.soldAmount)}${t.buyer ? ` · ${t.buyer}` : ''}`
                : st === 'dealer' && dl ? `At dealer since ${shortDate(dl.sentOn)} · ${dl.problem}`
                    : PAUSED.includes(st) ? `${STATUS[st]} since ${shortDate(t.pausedOn)}` : '';
        const it = item({
            avatar: (() => { const sp = el('span', { class: `tt-avatar is-tool is-${t.tool} is-3d`, 'aria-hidden': 'true' }); sp.innerHTML = svg3d(t.tool === 'bit' ? 'drill' : 'hammer', 30); return sp; })(),
            title: toolName(named),
            subText: [usageLine(t), toolLine(t), extra].filter(Boolean).join(' · '),
            icons: { what: t.tool, edit: st === 'active', del: isOwnerOrLocal() },
            pill: st === 'dealer' ? pill('Pending', 'is-warn') : warn ? pill(t.tool === 'bit' ? 'Warning size' : 'Past its feet', 'is-warn') : (t.tool === 'hammer' && st === 'active' && limits.hammerServiceFt > 0 && feetSinceService(t, app.history, { sameRig }) >= limits.hammerServiceFt) ? pill('Service due', 'is-warn') : pill(st === 'active' ? (t.tool === 'bit' ? 'Bit' : 'Hammer') : STATUS[st], st === 'active' ? 'is-ok' : st === 'sold' ? 'is-muted' : 'is-warn'),
            bodyKids: () => [
                warn ? el('p', { class: 'wk-warn' }, [icon('triangle-alert'), el('span', { text: `${warn}.` })]) : null,
                t.tool === 'bit' ? historyBlock(t) : null,
                careBlock(t),
                st === 'dealer' ? dealerForm(t) : null,
                st === 'active' ? purchaseForm(t) : null,
                st === 'active' || st === 'godown' || st === 'office' ? actionForm(t) : null,
                st === 'finished' ? sellForm(t) : null,
                el('div', { class: 'tt-acts' }, [
                    st !== 'active' && st !== 'dealer' ? btn(PAUSED.includes(st) ? 'Back to use' : 'Back in use', {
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
        points = toolPoints(app.history);
        const forRig = readTools().filter((t) => (rigId === LOCAL_RIG ? true : t.rigId === rigId) && (!only || t.tool === only));
        const s = toolSummary(forRig);
        const rigLabel = rigs.find((r) => r.id === rigId)?.name;
        const inUseTxt = only === 'bit' ? `${s.bitsInUse} in use` : only === 'hammer' ? `${s.hammersInUse} in use`
            : `${s.bitsInUse} bit${s.bitsInUse === 1 ? '' : 's'} and ${s.hammersInUse} hammer${s.hammersInUse === 1 ? '' : 's'} in use`;
        sheet.setSub(`${rigLabel ? `${rigLabel} · ` : ''}${inUseTxt}`);
        // Tabs (owner 19 Dec 2026): In use · At dealer (bits) · Godown · Office (hammers) · Ended (life over, refund, scrap).
        const tabOf = (t) => { const st = t.status || 'active'; return st === 'finished' || st === 'sold' ? 'ended' : st; };
        const n = (k) => forRig.filter((t) => tabOf(t) === k).length;
        const tabs = [
            { key: 'active', label: `In use (${n('active')})` },
            n('dealer') || only === 'bit' ? { key: 'dealer', label: `At dealer (${n('dealer')})` } : null,
            { key: 'godown', label: `Godown (${n('godown')})` },
            n('office') || only === 'hammer' ? { key: 'office', label: `Office (${n('office')})` } : null,
            { key: 'ended', label: `Ended (${n('ended')})` }
        ].filter(Boolean);
        if (!tabs.some((x) => x.key === tab)) tab = 'active';
        const list = forRig.filter((t) => tabOf(t) === tab)
            .sort((a, b) => String(b.purchasedOn || '').localeCompare(String(a.purchasedOn || '')));
        const bits = list.filter((t) => t.tool === 'bit');
        const hammers = list.filter((t) => t.tool === 'hammer');
        const top = [
            seg('tlView', [{ key: 'tools', label: only === 'bit' ? 'Bits' : only === 'hammer' ? 'Hammers' : 'Bits & hammers' }, { key: 'dealers', label: 'Distributors' }], view, (v) => { view = v; paying = null; phoneFor = null; sheet.say(''); render(); }),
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
            !list.length ? el('p', { class: 'tt-empty', text: tab === 'active' ? `Nothing in use. Add the ${only ? `${only}s` : 'bits and hammers'} on this rig.` : tab === 'dealer' ? 'Nothing at the dealer.' : tab === 'godown' ? 'Nothing in the godown.' : tab === 'office' ? 'Nothing handed to the office.' : 'Nothing ended yet.' }) : null,
            bestValueCard(),
            isOwnerOrLocal() ? limitsFold() : null
        ]).filter(Boolean));
        paintIcons();
    }

    window.addEventListener('drillrig:tools-changed', render);
    render();
    if (add) openBuyBill(app, { rigId, feet, onSaved: render });
}
