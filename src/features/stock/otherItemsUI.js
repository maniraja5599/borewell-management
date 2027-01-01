// Stock → Other items (owner, 18 Dec 2026): End cap, MS pipe, PVC pipe … kept on the rig.
//   page:  one line per counted item, the number left big, "used N this month" / "low"
//          + Add stock: pick an item from Rates › Other items, how many → saved.
//          The first time for an item it asks "How many are on the rig now?" (like the pipes).
//   item:  left now, Add stock, Adjust (the real count, with why: adjustStock.js), Warn below,
//          entries (owner deletes a wrong one).
// Final bills take items out by themselves (otherStockMath.js). Work (Collar, Welding …) is never counted.
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { currentUser, isOwnerOrLocal, rigById, visibleRigs } from '../../cloud/access.js';
import { adjustItem, byText, isUndone } from './adjustStock.js';
import { billRigId } from '../team/rigFilter.js';
import { el, btn, input, openSheet, countBox, rowIcons } from '../../ui/sheet.js';
import { paintIcons } from '../../ui/icon.js';
import { todayYmd } from '../workers/workersMath.js';
import { shortDate } from '../tools/toolsMath.js';
import { itemStock, lowItems, makeItemEntry, itemKey, isWork, qtyText, ITEM_KINDS } from './otherStockMath.js';
import { buyMarks } from './stockMath.js';
import { KEY5, isFive, showsFive } from './pipe5.js';
import { isMove } from './moveMath.js';
import { moveName, askDeleteMove } from './moveStore.js';
import { picks } from '../../ui/picks.js';
import { card, lab, two, cell, rupeeBox, shopPick, dayBill, buyFoot } from './buyForm.js';
import { payPart, savePurchase, newBuyId, ITEM_CAT } from '../cash/payPart.js';
import { cashRig } from './dieselForm.js';
import { cleanName } from '../dealers/dealerMath.js';

const readStock = () => storage.getList(STORAGE_KEYS.stock) || [];
const save = (app, list) => (app?.saveToStorage ? app.saveToStorage(STORAGE_KEYS.stock, list) : (storage.setList(STORAGE_KEYS.stock, list), true));
const changed = () => window.dispatchEvent(new CustomEvent('drillrig:stock-changed'));
const month = () => todayYmd().slice(0, 7);

/** Warn levels per item key, in the company profile (the owner sets them). */
export const itemLows = (app) => (app?.brand?.stockItemLow && typeof app.brand.stockItemLow === 'object' ? app.brand.stockItemLow : {});

export function itemsFor(app, rigId) {
    // the 5" pipe of 4.75" bores is a pipe row of its own in Stock (pipe5.js), not an other item
    const all = readStock();
    const entries = showsFive(app, all) ? all.filter((e) => !isFive(e)) : all;
    const list = itemStock({ entries, bills: app.history || [], rigId, rigOf: billRigId, month: month() });
    return { list, low: lowItems(list, itemLows(app)) };
}

/** Items that can be counted: Rates › Other items (and items on bills), not work. */
function pickable(app, counted) {
    const out = new Map();
    for (const it of counted) out.set(it.key, { name: it.name, unit: it.unit });
    for (const p of app.getExtraItemPresets?.() || []) {
        if (!isWork(p.name) && !out.has(itemKey(p.name))) out.set(itemKey(p.name), { name: p.name, unit: p.unit === 'ft' ? 'ft' : p.unit || 'nos' });
    }
    if (showsFive(app, readStock())) out.delete(KEY5); // counted as pipes
    return [...out.entries()].map(([key, v]) => ({ key, ...v }));
}

export function openOtherItems(app, { rigId = null, rigName = '' } = {}) {
    const sheet = openSheet({ title: 'Other items', sub: ['Stock', rigName].filter(Boolean).join(' · '), ic: 'package', onClose: () => window.removeEventListener('drillrig:stock-changed', render) });
    let adding = false;

    function render() {
        const { list, low } = itemsFor(app, rigId);
        const lows = itemLows(app);
        const rows = list.map((it) => {
            const w = low.find((x) => x.key === it.key);
            const sub = w ? (it.balance < 0 ? `short by ${qtyText(-it.balance, it.unit)} · add stock` : `low · below ${qtyText(lows[it.key], it.unit)}`)
                : it.usedMonth ? `used ${qtyText(it.usedMonth, it.unit)} this month` : 'none used this month';
            return el('button', { type: 'button', class: `sh-card oi-row${w ? ' is-warn' : ''}`, 'data-key': it.key, onclick: () => openItem(app, { rigId, key: it.key }) }, [
                el('span', { class: 'sh-tx' }, [el('strong', { text: it.name }), el('small', { text: sub })]),
                el('b', { class: 'sh-val', text: qtyText(it.balance, it.unit) })
            ]);
        });
        sheet.body.replaceChildren(...[
            ...rows,
            !list.length ? el('p', { class: 'sh-note', text: 'No item counted yet. Tap Add stock and pick an item (End cap, MS pipe …).' }) : null,
            adding ? addForm(app, { rigId, sheet, counted: list, onDone: () => { adding = false; render(); } }) : btn('Add stock', { kind: 'pri', ic: 'plus', cls: 'sh-add', onclick: () => { adding = true; render(); } }),
            el('p', { class: 'sh-note', text: 'Only items you add stock for are counted. A final bill with "MS pipe × 2" takes 2 out. Collar / welding (work, not things) is never counted.' })
        ].filter(Boolean));
        paintIcons();
    }
    window.addEventListener('drillrig:stock-changed', render);
    render();
}

/** "End cap" → "end caps", for "How many end caps …" (19 Dec 2026). */
const many = (it) => (it.unit === 'ft' ? `feet of ${it.name}` : /s$/i.test(it.name) ? it.name : `${it.name}s`);
const unitText = (u) => (u === 'ft' ? 'ft' : u === 'set' ? 'sets' : 'nos');
const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
/** The cost per piece of an item's last purchase (to fill in the next one). */
const lastItemCost = (key) => readStock().find((e) => e?.type === 'item' && e.kind === 'purchase' && itemKey(e.key || e.name) === key && Number(e.cost) > 0)?.cost || '';

/**
 * Pick an item and how many (one form: Other items › Add stock, the item page and Add purchase ›
 * Other item all use it). An item never counted: Add stock asks how many are on the rig now; Add purchase (buying)
 * takes the purchase and asks once, in the same page, whether some were there already.
 * `withCancel: false` hides Cancel (Add purchase has its own ✕). under = a link for the end of the form.
 */
export function addForm(app, { rigId, sheet, counted, onDone, fixedKey = null, withCancel = true, buying = false, dealer: startDealer = '', onDealer, start = {}, under = null }) {
    const items = pickable(app, counted);
    let key = fixedKey || (items.some((x) => x.key === start.key) ? start.key : null);
    let qty = start.qty || 0;
    let had = start.had || 0; // on the rig before the first purchase
    let costAuto = !start.cost; // the last cost filled in, not typed
    const day = dayBill({ id: 'oi', date: start.date, billNo: start.billNo });
    const costIn = input('oiCost', { 'data-money': '1', type: 'number', inputmode: 'numeric', min: '0', step: '1', placeholder: 'Optional', value: start.cost || '' });
    const after = el('p', { class: 'by-after' });
    const box = el('div', { class: 'oi-add by-form' });
    // From which shop and how it is paid: the same two parts as pipes, bits and hammers (22 Dec 2026).
    const cost = () => Math.max(0, Math.round(Number(costIn.value) || 0));
    const from = shopPick(app, { value: start.shop === '' ? null : start.shop || startDealer, kind: 'item', onChange: (x) => { onDealer?.(x); totals(); } });
    const pay = payPart(app, { id: 'oi', total: () => Math.round(cost() * qty), dealer: () => from.value(), rig: () => cashRig(rigId), onChange: () => totals() });
    pay.set(start.pay);
    const foot = buyFoot({ cls: 'oi-save', onSave: () => saveIt() });
    let q = null;
    const item = () => items.find((x) => x.key === key);
    const known = (k = key) => counted.find((c) => c.key === k);
    const onlyCount = () => !known() && !buying;
    function totals() {
        const it = item();
        if (!it) return;
        const c = cost();
        pay.refresh();
        pay.el.hidden = !(c && qty);
        const n = qtyText(qty, it.unit);
        after.textContent = onlyCount() ? 'Count them once. Then add what you buy; final bills take out by themselves.' : `After this: ${qtyText((known()?.balance ?? had) + qty, it.unit)} on the rig`;
        foot.set([`${n} ${it.name}`, c && qty ? pay.text() : ''].filter(Boolean).join(', '), onlyCount() ? n : c * qty || 'No price');
    }
    costIn.addEventListener('input', () => { costAuto = !costIn.value; totals(); });
    /** Another item: what was typed stays (owner, 29 Dec 2026). A first count and a purchase are two different numbers. */
    const pickItem = (k) => { if (key && !buying && Boolean(known(k)) !== Boolean(known())) qty = 0; key = k; had = 0; if (costAuto) costIn.value = ''; sheet.say(''); paint(); };
    const paint = () => {
        const it = item();
        const first = it && !known();
        const since = known()?.since || (first && buying ? todayYmd() : '');
        if (since) day.dateIn.min = since; else day.dateIn.removeAttribute('min');
        day.refresh();
        if (it && !first && !costIn.value) costIn.value = String(lastItemCost(key));
        const count = (id, value, label, onChange) => countBox(id, { value, max: 100000, decimal: it.unit === 'ft', after: () => unitText(it.unit), label, onChange });
        // type the number (owner, 19 Dec 2026), − / + for one more or less
        q = it ? count('oiQty', qty, first && !buying ? `${many(it)} on the rig now` : `${many(it)} bought`, (v) => { qty = v; totals(); }) : null;
        const which = fixedKey ? null : items.length
            ? el('div', {}, [lab('Which item'), picks('item', items.map((x) => ({ key: x.key, label: x.name })), key, pickItem, { label: 'Which item' }).el])
            : el('p', { class: 'sh-note', text: 'Add your items in Rates › Other items first (End cap, MS pipe …).' });
        box.replaceChildren(...[
            which || it ? card([which, ...(!it ? [] : onlyCount() ? [cell(`How many ${many(it)} are on the rig now?`, q.el, 'oiQty'), after]
                : [two(cell(`How many${it.unit === 'ft' ? ' feet' : ''}`, q.el, 'oiQty'), cell(`Price of one${it.unit === 'ft' ? ' ft' : it.unit === 'set' ? ' set' : ''}`, rupeeBox(costIn), 'oiCost')), after])]) : null,
            first && buying ? card([
                el('b', { class: 'by-first-h', text: `Were ${many(it)} on the rig already?` }), count('oiHad', had, `${many(it)} on the rig before this`, (v) => { had = v; totals(); }).el,
                el('small', { text: 'Asked only once, without the new ones. None there: leave it at 0.' })
            ], 'is-first') : null,
            it && !onlyCount() ? card([from.el, pay.el]) : null,
            it && !onlyCount() ? day.el : null,
            withCancel ? el('button', { type: 'button', class: 'by-other', text: 'Cancel', onclick: () => { sheet.say(''); onDone(); } }) : under,
            it ? foot.el : null
        ].filter(Boolean));
        totals();
        paintIcons();
    };
    const saveIt = () => {
        const it = item();
        const count = onlyCount();
        const buyId = count ? null : newBuyId();
        const n = q.input.value === '' ? '' : q.value();
        const paid = count || !(cost() > 0) ? { payLater: false, cash: [], text: '' } : pay.entries({ date: day.dateIn.value, note: `${qtyText(Number(n) || 0, it.unit)} × ${it.name}${from.value() ? ` · ${from.value()}` : ''}`, cat: ITEM_CAT, buyId });
        const res = makeItemEntry({ kind: count ? 'opening' : 'purchase', name: it.name, unit: it.unit, qty: n, cost: count ? 0 : costIn.value, day: count ? todayYmd() : day.dateIn.value, rigId,
            ...(count ? {} : { dealer: cleanName(from.value()), payLater: paid.payLater, buyId, billNo: day.textIn.value }) });
        const open = !count && !known() ? makeItemEntry({ kind: 'opening', name: it.name, unit: it.unit, qty: had, cost: 0, day: todayYmd(), rigId }) : null;
        if (res.error || open?.error) { sheet.say(res.error || open.error); q.input.focus(); return; }
        if (paid.error) { sheet.say(paid.error); return; }
        if (!savePurchase(app, STORAGE_KEYS.stock, [res.entry, open?.entry].filter(Boolean), paid.cash)) return;
        sheet.say(`${it.name}: ${count ? `${qtyText(res.entry.qty, it.unit)} on the rig now` : `${qtyText(res.entry.qty, it.unit)} added`}.${paid.text ? ` ${paid.text}.` : ''}`, true);
        changed();
        onDone();
    };
    paint();
    box.typed = () => ({ key, qty, had, cost: costAuto ? '' : costIn.value, billNo: day.textIn.value, date: day.dateIn.value, shop: from.value(), pay: pay.typed() });
    return box;
}

/** One item: left now, Add stock, Adjust, Warn below, entries. */
export function openItem(app, { rigId = null, key }) {
    const sheet = openSheet({ title: 'Other items', ic: 'package', onClose: () => window.removeEventListener('drillrig:stock-changed', render) });
    let adding = false;
    let editId = null; // ✏️ on an entry (19 Dec 2026): that entry's small form is open
    const lowIn = input('oiLow', { type: 'number', inputmode: 'decimal', min: '0', step: '1', placeholder: 'e.g. 5' });

    /** ✏️ an entry: how many (and the cost of a purchase), the date. Saves over the same entry. */
    function entryEdit(e, it) {
        const minus = e.kind === 'adjust';
        const q = minus
            ? { input: input(`oiEq${e.id.slice(-6)}`, { type: 'number', inputmode: 'decimal', step: 'any', 'data-pad': 'signed', value: String(e.qty), 'aria-label': 'Count change' }) }
            : countBox(`oiEq${e.id.slice(-6)}`, { value: e.qty, max: 100000, decimal: it.unit === 'ft', after: () => unitText(it.unit), label: 'How many' });
        const cost = e.kind === 'purchase' ? input(`oiEc${e.id.slice(-6)}`, { 'data-money': '1', type: 'number', inputmode: 'numeric', min: '0', step: '1', value: e.cost ? String(e.cost) : '', placeholder: 'Optional' }) : null;
        const day = input(`oiEd${e.id.slice(-6)}`, { type: 'date', value: e.day, max: todayYmd() });
        const saveEdit = () => {
            const res = makeItemEntry({ kind: e.kind, name: e.name || it.name, unit: e.unit || it.unit, qty: q.input.value === '' ? '' : Number(q.input.value), cost: cost?.value, day: day.value, rigId: e.rigId, note: e.note, ...buyMarks(e) });
            if (res.error) { sheet.say(res.error); return; }
            const next = { ...res.entry, id: e.id, createdAt: e.createdAt || res.entry.createdAt, editedAt: new Date().toISOString() };
            if (!save(app, readStock().map((x) => (x.id === e.id ? next : x)))) return;
            editId = null;
            sheet.say('Entry changed.', true);
            changed();
        };
        return el('div', { class: 'oi-add oi-edit' }, [
            el('div', { class: 'sh-lab', text: minus ? 'COUNT CHANGE (MINUS TAKES OUT)' : 'HOW MANY' }),
            minus ? el('div', { class: 'sh-box' }, [q.input]) : q.el,
            cost ? el('div', { class: 'sh-lab', text: 'COST PER PIECE' }) : null,
            cost ? el('div', { class: 'sh-box' }, [el('span', { class: 'sh-rs', text: '₹' }), cost]) : null,
            el('div', { class: 'sh-lab', text: 'DATE' }),
            el('div', { class: 'sh-box' }, [day]),
            el('div', { class: 'df-acts' }, [btn('Cancel', { onclick: () => { editId = null; render(); } }), btn('Save changes', { kind: 'pri', ic: 'check', cls: 'oi-edit-save', onclick: saveEdit })])
        ].filter(Boolean));
    }

    function render() {
        const { list } = itemsFor(app, rigId);
        const it = list.find((x) => x.key === key);
        if (!it) { sheet.close(); return; }
        const lows = itemLows(app);
        lowIn.value = lows[key] ? String(lows[key]) : '';
        sheet.setSub([visibleRigs().length > 1 ? rigById(rigId)?.name : '', it.name].filter(Boolean).join(' · '));
        const saveLow = () => {
            const v = Math.max(0, Number(lowIn.value) || 0);
            const next = { ...lows };
            if (v > 0) next[key] = v; else delete next[key];
            Object.assign(app.brand, { stockItemLow: next });
            app.saveToStorage?.(STORAGE_KEYS.brand, app.brand);
            sheet.say(v > 0 ? `Warns when ${it.name} is ${qtyText(v, it.unit)} or less.` : 'No warning for this item.', true);
            changed();
        };
        sheet.body.replaceChildren(...[
            el('div', { class: 'tt-card df-big' }, [
                el('div', {}, [
                    el('strong', { text: `${qtyText(it.balance, it.unit)} left` }),
                    el('small', { text: `In ${qtyText(it.in, it.unit)} · used on bills ${qtyText(it.used, it.unit)} (from ${shortDate(it.since)})` })
                ])
            ]),
            adding ? addForm(app, { rigId, sheet, counted: list, fixedKey: key, onDone: () => { adding = false; render(); } }) : el('div', { class: 'df-acts' }, [
                btn('Adjust', { kind: 'soft', ic: 'pencil', cls: 'oi-adjust', onclick: () => adjustItem(app, { rigId, rigName: visibleRigs().length > 1 ? rigById(rigId)?.name : '', it }) }),
                btn('Add stock', { kind: 'pri', ic: 'plus', onclick: () => { adding = true; render(); } })
            ]),
            // the warn level is in the company profile: the owner sets it (like the pipe alert levels)
            isOwnerOrLocal() ? el('div', { class: 'sh-lab', text: 'WARN WHEN BELOW' }) : null,
            isOwnerOrLocal() ? el('div', { class: 'sh-box' }, [lowIn, btn('Save', { kind: 'soft', cls: 'oi-low-save', onclick: saveLow })]) : null,
            el('div', { class: 'sh-lab', text: 'ENTRIES' }),
            el('div', { class: 'dp-fills' }, it.entries.filter((e) => !isUndone(e)).slice(0, 40).flatMap((e) => [el('div', { class: 'dp-fill' }, [
                el('span', { class: 'dp-tx' }, [el('strong', { text: `${isMove(e) ? moveName(e) : e.fix ? 'Adjusted' : ITEM_KINDS[e.kind] || e.kind} · ${shortDate(e.day)}` }), e.amount || e.note ? el('small', { text: [e.amount ? `${qtyText(e.qty, it.unit)} × ${inr(e.cost)} = ${inr(e.amount)}` : '', e.note, byText(e, currentUser()?.id)].filter(Boolean).join(' · ') }) : null]),
                el('span', { class: 'dp-amt' }, [el('b', { text: `${(e.kind === 'adjust' || isMove(e)) && e.qty > 0 ? '+' : ''}${qtyText(e.qty, it.unit)}` })]),
                rowIcons({
                    what: 'entry',
                    onEdit: isMove(e) ? null : () => { editId = editId === e.id ? null : e.id; sheet.say(''); render(); },
                    onDelete: isOwnerOrLocal() ? () => isMove(e) ? askDeleteMove(app, e) : app.confirmDeleteModal?.({
                        title: 'Delete this entry?', subtitle: 'Only if it was added by mistake', itemLabel: `${it.name} · ${ITEM_KINDS[e.kind] || e.kind} · ${shortDate(e.day)}`,
                        message: 'The count changes at once.', confirmBtnLabel: 'Delete',
                        onConfirm: () => { save(app, readStock().filter((x) => x.id !== e.id)); changed(); }
                    }) : null
                })
            ].filter(Boolean)), editId === e.id ? entryEdit(e, it) : null].filter(Boolean)))
        ].filter(Boolean));
        paintIcons();
    }
    window.addEventListener('drillrig:stock-changed', render);
    render();
}
