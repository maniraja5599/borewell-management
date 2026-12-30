// Bits & Hammers sheet, per rig: add a purchase (with price), see what is in use, mark one finished
// (worn out / cracked), sell finished ones as scrap. Owner: everything. Manager: their rigs.
// Office staff: with the "stock" tick. Only the owner deletes. Logic: toolsMath.js.
// 15 Dec 2026 (owner pick P1): new purchases are a purchase bill (buyBill.js); price at each dealer;
// brands as a best-value medal list. 22 Dec 2026: the Distributors tab became the Dealers page (dealers/).
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { can, isOwnerOrLocal, visibleRigs, getCurrentRig, lockedText, currentUser, rigById } from '../../cloud/access.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { svg3d } from '../../ui/icons3d.js';
import { el, btn, field, input, seg, openSheet, item, label, pill, rowIcons } from '../../ui/sheet.js';
import { rigPick } from '../../ui/rigPick.js';
import { todayYmd } from '../workers/workersMath.js';
import {
    KINDS, NEW_BIT_MM, STATUS, aKind, artOf, isKind, kindOf, shortName, toolLimits, makeTool, finishTool, sellTool, reuseTool,
    toolName, toolLine, toolSummary, knownBrands, shortDate, BIT_PROBLEMS, WARN_MM_CHIPS, PAUSED,
    parkTool, sendToDealer, dealerAnswer, openDealer, moveTool
} from './toolsMath.js';
import { billDay } from '../stock/stockMath.js';
import { cachedToolUsage, lastMm, bitHistory, toolPoints } from '../work/workMath.js';
import { boreCount, casingFeet, newFeet } from '../../core/bores.js';
import { toolFeet, lifeInfo, brandStats, bitWear, feetBefore, feetBills, feetFixed } from './toolLife.js';
import { billRigId, multiRig } from '../team/rigFilter.js';
import { wasOnRig, withAway } from '../../cloud/moved.js';
import { toolAway } from '../units/movedSync.js';
import { openBuyBill, dealersOf, canExpense } from './buyBill.js';
import { lastPrices, bestValue, linkedExpense, takeOffExpense } from './buyMath.js';
import { dealersSub, openDealers } from '../dealers/dealersUI.js';
import { bookNamed, dealerMoney } from '../dealers/dealerStore.js';
import { makeEntry, PAID_BY, LOCAL_HOLDER, categories } from '../cash/cashMath.js';
import { adjustToolFeet } from './toolAdjust.js';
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
    const cost = input('tcCost', { 'data-money': '1', type: 'text', inputmode: 'decimal', placeholder: 'Optional', maxlength: '9' });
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
    const sheet = openSheet({ title: hammer ? `${KINDS[kindOf(t0)].name} serviced` : 'Bit sharpened', sub: toolName(t0), ic: hammer ? 'wrench' : 'sparkles' });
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
                        const what = hammer ? [`${KINDS[kindOf(t)].name} service`, toolName(t), [...res.record.parts, res.record.note].filter(Boolean).join(', ')] : ['Bit sharpening', toolName(t), `${res.record.mmAfter} mm`];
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

/** Delete one added by mistake, with its price in Expenses when asked. Returns saved or not. */
export function dropTool(app, t, withExpense = false) {
    const cash = storage.getList(STORAGE_KEYS.cash) || [];
    const e = withExpense ? linkedExpense(cash, t) : null;
    if (e) {
        const r = takeOffExpense(e, t.price);
        if (!app.saveToStorage(STORAGE_KEYS.cash, r.remove ? cash.filter((x) => x.id !== e.id) : cash.map((x) => (x.id === e.id ? r.entry : x)))) return false;
        window.dispatchEvent(new CustomEvent('drillrig:cash-changed'));
    }
    return saveTools(app, readTools().filter((x) => x.id !== t.id));
}

const LOCAL_RIG = 'local'; // single-user phone (no rigs from the cloud yet)

/** Is this bill a bore of this bit / hammer: made on the rig it was on that day? The ONE rule for every feet count. */
export const billOfTool = (b, t) => t.rigId === LOCAL_RIG || (!multiRig() && !t.rigLog?.length) || wasOnRig(t, billRigId(b), billDay(b));
const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

/** The Bits, the Hammers or the OB hammers page: never two in one (owner, 19, 25 and 30 Dec 2026). kind: 'bit' | 'hammer' | 'ob'. */
export function openTools(app, { rigId: startRig, kind = 'bit', show = '' } = {}) { // show: this one opens at once (Find)
    const only = KINDS[kind] ? kind : 'bit';
    const K = KINDS[only];
    if (!can('stock')) { app?.showToast?.(lockedText(K.page)); return; }
    const rigs = visibleRigs().length ? visibleRigs() : [{ id: LOCAL_RIG, name: '' }];
    // A rig asked for (Stock's rig chip, a bit's warning card) opens first (15 Dec 2026 fix).
    let rigId = rigs.some((r) => r.id === startRig) ? startRig : rigs.some((r) => r.id === getCurrentRig()?.id) ? getCurrentRig().id : rigs[0].id;
    let tab = 'active';
    const tabOf = (t) => { const st = t?.status || 'active'; return st === 'finished' || st === 'sold' ? 'ended' : st; };
    { const t = show && readTools().find((x) => x?.id === show); if (t) tab = tabOf(t); }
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
                if (!dropTool(app, t, withExpense)) return;
                sheet.say(`${toolName(t)} deleted${withExpense ? ` · ${inr(t.price)} off Expenses` : ''}.`, true);
                render();
            }
        });
    }

    const sheet = openSheet({ title: K.page, sub: '', ic: K.art, onClose: () => window.removeEventListener('drillrig:tools-changed', render) });
    { const h = sheet.body.closest('.tt-sheet')?.querySelector('.tt-head .tt-tile.is-head'); if (h) { h.innerHTML = svg3d(K.art, 30); h.classList.add('is-3d'); } }

    function purchaseForm(existing, onDone) {
        const uid = existing ? existing.id.slice(-6) : 'new';
        const kind = K.tool;
        const size = existing?.size || K.size;
        const code = input(`tlCode${uid}`, { type: 'text', maxlength: '40', placeholder: 'e.g. KB-1023', value: existing?.code || '', autocapitalize: 'characters' });
        const brandList = `tlBrands${uid}`;
        const brand = input(`tlBrand${uid}`, { type: 'text', maxlength: '60', placeholder: 'e.g. Mission', value: existing?.brand || '', list: brandList });
        const brands = el('datalist', { id: brandList }, knownBrands(readTools(), only).map((b) => el('option', { value: b })));
        const mm = input(`tlMm${uid}`, { type: 'number', inputmode: 'decimal', min: '50', max: '400', step: '0.5', value: existing ? (existing.newMm ?? '') : toolLimits(app.brand).newBitMm });
        const price = input(`tlPrice${uid}`, { 'data-money': '1', type: 'number', inputmode: 'numeric', min: '0', step: '1', placeholder: 'e.g. 9500', value: existing?.price ?? '' });
        const date = input(`tlDate${uid}`, { type: 'date', value: existing?.purchasedOn || todayYmd(), max: todayYmd() });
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
        const showKind = () => {
            codeLabel.textContent = kind === 'bit' ? 'Bit ID' : 'Hammer number (optional)';
            code.placeholder = kind === 'bit' ? 'e.g. KB-1023' : 'If it has one';
            codeHint.hidden = kind !== 'bit';
            mmField.hidden = kind !== 'bit';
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
    // More than one rig: also Move to another rig (from the godown: Use on another rig).
    function actionForm(t) {
        const uid = t.id.slice(-6);
        const st = t.status || 'active';
        const bit = t.tool === 'bit';
        const opts = (st === 'active'
            ? (bit ? [['dealer', 'Send to dealer'], ['godown', 'Kept in godown'], ['life', 'Life over'], ['scrap', 'Sold as scrap']]
                : [['godown', 'Kept in godown'], ['office', 'Handed over to office'], ['life', 'Life over'], ['scrap', 'Sold as scrap']])
            : [...(bit ? [['dealer', 'Send to dealer']] : []), ['life', 'Life over'], ['scrap', 'Sold as scrap']]).map(([key, lbl]) => ({ key, label: lbl }));
        const others = rigs.filter((r) => r.id !== t.rigId);
        if (others.length) opts.push({ key: 'move', label: st === 'active' ? 'Move to another rig' : 'Use on another rig' });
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
            } else if (pick === 'move') {
                let to = '';
                const go = btn('Move', { kind: 'pri', ic: 'check', cls: 'tt-wide', onclick: () => {
                    const r = moveTool(t, { rigId: to, date: date.value });
                    if (r.error) { fail(r.error); return; }
                    done(withAway(r.tool, toolAway(r.tool, app.history)), `${toolName(t)} is on ${rigs.find((x) => x.id === to)?.name || 'the other rig'} now.`);
                } });
                kids.push(el('div', { class: 'tt-block' }, [el('span', { class: 'tt-mini', text: 'To which rig?' }),
                    rigPick(`tlMove${uid}`, others.map((r) => ({ key: r.id, label: r.name })), to, (k) => { to = k; err.hidden = true; }, { title: 'Choose the rig' })]),
                field(date.id, 'From', date, 'Bores from this day count on the new rig. The feet it ran before stay with it.'), go);
            }
            box.replaceChildren(...kids);
            paintIcons();
        };
        return el('div', { class: 'tt-form is-inline' }, [
            el('span', { class: 'tt-mini', text: `${K.name} action` }),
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
        const amt = input(`tlDlAmt${uid}`, { 'data-money': '1', type: 'text', inputmode: 'numeric', maxlength: '9', placeholder: '0' });
        const date = input(`tlDlDay${uid}`, { type: 'date', value: todayYmd(), max: todayYmd(), min: rec.sentOn, class: 'tt-input pp-date' });
        const amtField = field(amt.id, 'You paid (₹)', amt, 'More than ₹0 goes to Expenses · Service.');
        const err = el('p', { class: 'tt-msg', role: 'alert', hidden: true });
        // Refund while we still owe this dealer: money in hand, or taken off what we owe (22 Dec 2026). Never guessed.
        const owe = dealerMoney() ? bookNamed(app, rec.to || t.from)?.due || 0 : 0;
        let fromDue = null;
        const how = owe > 0 ? el('div', { class: 'tt-block', hidden: true }, [el('span', { class: 'tt-mini', text: `You owe ${rec.to || t.from} ${inr(owe)}. The refund was` }),
            seg(`tlDlHow${uid}`, [{ key: 'cash', label: 'Given to me' }, { key: 'due', label: 'Taken off that' }], '', (v) => { fromDue = v === 'due'; show(); })]) : null;
        const show = () => {
            if (how) how.hidden = kind !== 'refund';
            amtField.hidden = !(kind === 'repaired' || kind === 'refund');
            amtField.querySelector('label').textContent = kind === 'refund' ? 'Refund (₹)' : 'You paid (₹)';
            const hint = amtField.querySelector('small'); if (hint) hint.textContent = kind === 'refund' ? (fromDue ? 'You pay the dealer this much less.' : 'Shows in Money as a refund. The bit’s price stays the same.') : 'More than ₹0 goes to Expenses · Service.';
        };
        const opts = [{ key: 'repaired', label: 'Repaired and given back' }, { key: 'refund', label: 'Refund money' }, { key: 'rejected', label: 'Not accepted' }];
        const f = el('div', { class: 'tt-form is-inline' }, [
            el('p', { class: 'tt-hint', text: `Pending · ${rec.problem} · sent to ${rec.to || 'dealer'} on ${shortDate(rec.sentOn)}${rec.mm ? ` · ${rec.mm} mm` : ''}` }),
            el('span', { class: 'tt-mini', text: 'Dealer answer' }),
            seg(`tlDlKind${uid}`, opts, kind, (v) => { kind = v; show(); }),
            el('div', { class: 'tt-fields is-half' }, [amtField, field(date.id, 'Date', date)]),
            how,
            err,
            btn('Save answer', { kind: 'pri', ic: 'check', cls: 'tt-wide', onclick: () => {
                if (kind === 'refund' && how && fromDue === null) { err.hidden = false; err.textContent = 'Tap how the refund was given.'; return; }
                const r = dealerAnswer(t, { kind, date: date.value, amount: amt.value, fromDue: fromDue === true });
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
        const amount = input(`tlAmt${t.id.slice(-6)}`, { 'data-money': '1', type: 'number', inputmode: 'numeric', min: '0', placeholder: 'e.g. 1200' });
        const date = input(`tlSold${t.id.slice(-6)}`, { type: 'date', value: todayYmd(), max: todayYmd() });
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
        const showBits = only === 'bit';
        const showHammers = !showBits;
        return el('details', { class: 'tt-fold tt-card' }, [
            el('summary', {}, [el('span', { class: 'tt-tile is-grey' }, [icon('bell')]), el('span', { class: 'tt-fold-title', text: { bit: 'Bit warning size', hammer: 'Hammer feet & service', ob: 'OB hammer feet & service' }[only] }), el('span', { class: 'tt-chev', 'aria-hidden': 'true' }, [icon('chevron-right')])]),
            el('div', { class: 'tt-fold-body' }, [
                showBits ? el('span', { class: 'tt-mini', text: 'Warn me when a bit is at' }) : null,
                showBits ? mmChips : null,
                showBits ? mmBox : null,
                showBits ? el('p', { class: 'tt-hint', text: 'Only a light warning. The bit stays in use till you end it.' }) : null,
                showBits ? field('tlLimNew', 'New bit size (mm)', nb, 'Can also be changed on each new bit.') : null,
                only === 'hammer' ? field('tlLimH65', 'Warn me after (ft)', h65) : only === 'ob' ? field('tlLimH9', 'Warn me after (ft)', h9, 'Only the casing pipe feet count.') : null,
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
    /** Hammer: services + due line + "Serviced"; bit: sharpenings + "Sharpened" (owner 5-B). */
    function careBlock(t) {
        const st = t.status || 'active';
        const hammer = t.tool === 'hammer';
        if (!hammer) return null; // bits: no "Sharpened" (owner 19 Dec 2026); old sizes show in the history
        const recs = t.services || [];
        if (st !== 'active' && !recs.length) return null;
        const every = limits.hammerServiceFt;
        const since = hammer ? feetSinceService(t, app.history, { sameRig: billOfTool }) : 0;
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

    /** Its feet, the last time they were put right, and Adjust (it ran before the app, or on another rig). */
    function feetBlock(t) {
        const ft = (n) => `${Math.round(Number(n) || 0).toLocaleString('en-IN')} ft`;
        const last = (t.feetFix || []).at(-1);
        const by = last?.by?.name && last.by.id !== currentUser()?.id ? ` · by ${last.by.name}` : '';
        return el('div', { class: 'tl-feet' }, [
            el('span', {}, [
                el('strong', { text: `${ft(info(t).used)} till now` }),
                el('small', { text: last ? `Adjusted ${ft(last.was)} → ${ft(last.now)} on ${shortDate(last.day)} · ${last.note || last.why}${by}` : 'Feet come from your bills. Used before the app? Tap Adjust.' })
            ]),
            btn('Adjust', { ic: 'pencil', cls: 'tl-adjust', onclick: () => adjustToolFeet(app, {
                find: () => readTools().find((x) => x.id === t.id) || null,
                used: (x) => toolFeet(readTools(), app.history, { sameRig: billOfTool })[x.id]?.feet || 0,
                save: (x) => { const ok = saveTools(app, readTools().map((y) => (y.id === x.id ? x : y))) !== false; render(); return ok; },
                name: toolName(t), rigName: multiRig() ? rigById(t.rigId)?.name : ''
            }) })
        ]);
    }

    // ---- A hammer in use, big: "1,620 ft run of 10,000 ft" with its bar, and where its feet come from (canvas 30 Dec 2026).
    const FEW = 3;
    const allBills = new Set(); // hammers whose whole list is open
    const nf = (n) => Math.round(Number(n) || 0).toLocaleString('en-IN');
    function runBlock(t) {
        const x = info(t);
        return el('div', { class: `tl-run is-${only}${x.pct >= 100 ? ' is-over' : ''}` }, [
            el('p', {}, [el('strong', { text: `${nf(x.used)} ft` }), el('span', { text: ` run of ${nf(x.life)} ft` })]),
            el('div', { class: 'tl-life', role: 'img', 'aria-label': `${x.pct}% of its life` }, [el('span', { class: 'tl-bar' }, [el('span', { class: 'tl-fill', style: `width:${Math.min(100, x.pct)}%` })]), el('b', { text: `${x.pct}%` })])
        ]);
    }
    /** "620 ft bore less 100 ft casing" · "Re-bore, 300 to 600 ft" · "3 bores, 600 ft less 120 ft casing". */
    function boreWords(s, ft) {
        const cased = casingFeet(s);
        const n = boreCount(s);
        const all = `${nf(s.totalDepth)} ft`;
        const bore = s.drillingType === 'repair' && n === 1 ? `Re-bore, ${nf(s.oldBoreDepth)} to ${all}` : n > 1 ? `${n} bores, ${all}` : `${all} bore`;
        const full = newFeet(s);
        const part = only === 'hammer' && ft < full - cased - 1 ? ', changed in this bore' : '';
        return `${bore}${cased ? (only === 'ob' ? `, ${nf(cased)} ft casing` : ft > full - cased ? '' : ` less ${nf(cased)} ft casing`) : only === 'ob' ? ', casing typed in Work details' : ''}${part}`;
    }
    function billsCard(t, many) {
        const list = feetBills(t, readTools(), app.history, { sameRig: billOfTool });
        const open = allBills.has(t.id);
        const line = (title, sub, ft) => el('li', {}, [el('span', {}, [el('strong', { text: title }), sub ? el('small', { text: sub }) : null]), el('b', { text: `${ft < 0 ? '−' : '+'}${nf(Math.abs(ft))} ft` })]);
        const fixed = feetFixed(t);
        const away = feetBefore(t) - fixed;
        const shown = open ? list.slice(0, 300) : list.slice(0, FEW);
        return el('div', { class: `tt-card tl-bills is-${only}` }, [
            el('strong', { class: 'tl-bills-h', text: many ? `Feet from each bill: ${shortName(t)}` : 'Feet from each bill' }),
            list.length || fixed || away ? el('ul', {}, [
                ...shown.map(({ bill, ft }) => line([bill.billNo ? `#${bill.billNo}` : 'Bill', bill.custLocation || bill.custName].filter(Boolean).join(', '), boreWords(bill.snapshot || {}, ft), ft)),
                away ? line('On another rig before', '', away) : null,
                fixed ? line('Adjusted by hand', (t.feetFix || []).at(-1)?.why || '', fixed) : null
            ].filter(Boolean)) : el('p', { class: 'tt-hint', text: 'No bill on this rig since it was bought.' }),
            list.length > FEW ? el('button', { type: 'button', class: 'tl-more', text: open ? 'Show less' : `Show all ${list.length} bills`, onclick: () => { if (open) allBills.delete(t.id); else allBills.add(t.id); render(); } }) : null,
            el('p', { class: 'tl-bills-n', text: only === 'ob' ? 'Only the casing pipe feet of each bill are added here.' : 'The casing pipe feet are taken off. They belong to the OB hammer.' })
        ].filter(Boolean));
    }

    // Life bar under the name (in use only).
    function lifeBar(t) {
        if (t.tool === 'bit') {
            // From new (165) to 158 mm, the same bar as in Work details (owner, 23 Dec 2026).
            const mm = lastMm(t, usage);
            const w = bitWear(mm, t, limits);
            const pct = w.pct;
            const cls = `is-${w.state}`;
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
            if (e.kind === 'away') return [`On another rig before · ${e.bores} point${e.bores === 1 ? '' : 's'} · ${e.ft.toLocaleString('en-IN')} ft${e.day ? ` · till ${shortDate(e.day)}` : ''}`, e.mm !== null ? `${e.mm} mm` : ''];
            if (e.kind === 'moved') return [`Moved to ${rigById(e.rigId)?.name || 'another rig'} · ${shortDate(e.day)}`, ''];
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
        const big = st === 'active' && t.tool === 'hammer'; // its feet stand big below the row
        const since = t.firstUsedOn || t.purchasedOn || named.firstUsedOn; // the day its feet start (toolLife.js)
        const mmNow = t.tool === 'bit' ? lastMm(t, usage) : null;
        const bitLow = st === 'active' && mmNow !== null && mmNow <= limits.bitWarnMm;
        const warn = t.tool === 'bit' ? (bitLow ? `${mmNow} mm: at your warning size (${limits.bitWarnMm} mm). You can keep using it` : null)
            : st === 'active' && x.warn ? `Ran ${x.used.toLocaleString('en-IN')} ft: past ${x.life.toLocaleString('en-IN')} ft` : null;
        const dl = openDealer(t);
        const extra = st === 'finished' ? `Ended ${shortDate(t.finishedOn)}${t.finishReason ? ` · ${t.finishReason}` : ''}`
            : st === 'sold' ? `Sold ${shortDate(t.soldOn)} for ${inr(t.soldAmount)}${t.buyer ? ` · ${t.buyer}` : ''}`
                : st === 'dealer' && dl ? `At dealer since ${shortDate(dl.sentOn)} · ${dl.problem}`
                    : PAUSED.includes(st) ? `${STATUS[st]} since ${shortDate(t.pausedOn)}`
                        : t.rigLog?.length ? `from ${rigById(t.rigLog.at(-1).rigId)?.name || 'another rig'} on ${shortDate(t.rigLog.at(-1).until)}` : '';
        const it = item({
            avatar: (() => { const sp = el('span', { class: `tt-avatar is-tool is-${t.tool} is-3d`, 'aria-hidden': 'true' }); sp.innerHTML = svg3d(artOf(t), 30); return sp; })(),
            title: shortName(named),
            cls: 'is-wrap2 is-2lines',
            subText: big ? [`${since ? `In use from ${shortDate(since)}, ` : ''}${x.bores} bore${x.bores === 1 ? '' : 's'}`, extra].filter(Boolean).join(' · ') : [usageLine(t), extra, toolLine(t)].filter(Boolean).join(' · '), // what matters now comes first: a closed row shows two lines
            icons: { what: K.one, edit: st === 'active', del: isOwnerOrLocal() },
            pill: st === 'dealer' ? pill('Pending', 'is-warn') : warn ? pill(t.tool === 'bit' ? 'Warning size' : 'Past its feet', 'is-warn') : (t.tool === 'hammer' && st === 'active' && limits.hammerServiceFt > 0 && feetSinceService(t, app.history, { sameRig: billOfTool }) >= limits.hammerServiceFt) ? pill('Service due', 'is-warn')
                : st === 'active' ? null : pill(STATUS[st], st === 'sold' ? 'is-muted' : 'is-warn'), // on the Bits page every row is a bit
            bodyKids: () => [
                warn ? el('p', { class: 'wk-warn' }, [icon('triangle-alert'), el('span', { text: `${warn}.` })]) : null,
                t.tool === 'bit' ? historyBlock(t) : null,
                careBlock(t),
                st !== 'sold' ? feetBlock(t) : null,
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
        if (st === 'active' && !big) it.querySelector('.tt-row-main')?.append(lifeBar(t));
        it.dataset.tool = t.id;
        return it;
    }

    // Best value (owner pick B): brands from finished ones, lowest ₹ per foot first, with medals
    // and the distributor that sells that brand cheapest.
    function bestValueCard() {
        const all = readTools();
        const blocks = [[K.page, bestValue(brandStats(all, feet, only), all, only)]].filter(([, rows]) => rows.length);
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

    /** Price of one brand at each dealer, cheapest first (only when two or more sell it). */
    function priceCards() {
        const tools = readTools();
        // Price at each distributor, per brand
        const out = [];
        for (const b of knownBrands(tools, only)) {
            const rows = lastPrices(tools, { kind: only, brand: b }).filter((r) => r.dealer);
            if (rows.length < 2) continue;
            const max = Math.max(...rows.map((r) => r.price));
            out.push(el('div', { class: 'tt-card tl-pr' }, [
                el('div', { class: 'tt-form-head' }, [el('strong', { text: `${b} ${K.one}: price at each dealer` })]),
                ...rows.map((r, i) => el('div', { class: 'tl-pr-r' }, [
                    el('span', { class: 'tl-pr-n', text: r.dealer }),
                    el('span', { class: 'tl-pr-bar' }, [el('i', { class: i === 0 ? 'is-best' : '', style: `width:${Math.max(8, Math.round((r.price / max) * 100))}%` })]),
                    el('b', { text: inr(r.price) }),
                    i === 0 ? el('span', { class: 'tl-pr-best', text: 'BEST' }) : el('span', { class: 'tl-pr-best is-blank' })
                ]))
            ]));
        }
        return out;
    }

    function render() {
        usage = cachedToolUsage(app.history, app._bigListVersion || 0);
        feet = toolFeet(readTools(), app.history, { sameRig: billOfTool });
        limits = toolLimits(app.brand);
        points = toolPoints(app.history);
        const forRig = readTools().filter((t) => (rigId === LOCAL_RIG ? true : t.rigId === rigId) && isKind(t, only));
        const s = toolSummary(readTools().filter((t) => isKind(t, only)), { rigId: rigId === LOCAL_RIG ? null : rigId });
        const rigLabel = rigs.find((r) => r.id === rigId)?.name;
        const inUseTxt = `${{ bit: s.bitsInUse, hammer: s.hammersInUse, ob: s.obInUse }[only]} in use`;
        sheet.setSub(`${rigLabel ? `${rigLabel} · ` : ''}${inUseTxt}`);
        // Tabs (owner 19 Dec 2026): In use · At dealer (bits) · Godown · Office (hammers) · Ended (life over, refund, scrap).
        const n = (k) => forRig.filter((t) => tabOf(t) === k).length;
        const tabs = [
            { key: 'active', label: `In use (${n('active')})` },
            only === 'bit' ? { key: 'dealer', label: `At dealer (${n('dealer')})` } : null,
            { key: 'godown', label: `Godown (${n('godown')})` },
            only !== 'bit' ? { key: 'office', label: `Office (${n('office')})` } : null,
            { key: 'ended', label: `Ended (${n('ended')})` }
        ].filter(Boolean);
        if (!tabs.some((x) => x.key === tab)) tab = 'active';
        const list = forRig.filter((t) => tabOf(t) === tab)
            .sort((a, b) => String(b.purchasedOn || '').localeCompare(String(a.purchasedOn || '')));
        const top = [
            rigs.length > 1 ? rigPick('tlRig', rigs.map((r) => ({ key: r.id, label: r.name })), rigId, (v) => { rigId = v; render(); }) : null
        ];
        const addBtn = btn(`Buy ${aKind(only)}`, { kind: 'pri', ic: 'plus', cls: 'tt-wide', onclick: () => openBuyBill(app, { kind: only, rigId, feet, onSaved: render }) });
        sheet.body.replaceChildren(...[
            ...top,
            addBtn,
            seg('tlTab', tabs, tab, (v) => { tab = v; render(); }),
            // hammers in use: each in its own card with its feet big, then where the feet come from
            ...(tab === 'active' && only !== 'bit' ? list.flatMap((t) => [el('div', { class: 'tt-card' }, [el('div', { class: 'tt-list' }, [row(t)]), runBlock(t)]), billsCard(t, list.length > 1)])
                : [list.length ? el('div', { class: 'tt-card' }, [el('div', { class: 'tt-list' }, list.map(row))]) : null]),
            !list.length ? el('p', { class: 'tt-empty', text: tab === 'active' ? only === 'ob' ? 'No OB hammer yet. It drills the casing pipe feet: buy one here and its feet come from your bills.' : `Nothing in use. Add the ${K.many} on this rig.` : tab === 'dealer' ? 'Nothing at the dealer.' : tab === 'godown' ? 'Nothing in the godown.' : tab === 'office' ? 'Nothing handed to the office.' : 'Nothing ended yet.' }) : null,
            el('div', { class: 'tt-card tt-stats' }, [
                el('div', {}, [el('small', { text: 'Bought this month' }), el('strong', { text: inr(s.boughtThisMonth) })]),
                el('div', {}, [el('small', { text: 'Scrap sold' }), el('strong', { text: inr(s.scrapTotal) })])
            ]),
            el('button', { type: 'button', class: 'sh-report', onclick: () => openDealers(app, { rigId: rigId === LOCAL_RIG ? null : rigId }) }, [
                el('span', { class: 'sh-report-t', text: 'Dealers' }), el('small', { text: dealersSub(app) }), el('span', { class: 'sh-report-go', 'aria-hidden': 'true', text: '›' })
            ]),
            bestValueCard(),
            ...priceCards(),
            isOwnerOrLocal() ? limitsFold() : null
        ].filter(Boolean));
        paintIcons();
    }

    window.addEventListener('drillrig:tools-changed', render);
    render();
    if (show) { const r = sheet.body.querySelector(`.tt-item[data-tool="${CSS.escape(show)}"]`); r?.querySelector('.tt-row')?.click(); setTimeout(() => r?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 120); }
}
