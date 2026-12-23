// Stock → Other items (owner, 18 Dec 2026): End cap, MS pipe, PVC pipe … kept on the rig.
//   page:  one line per counted item, the number left big, "used N this month" / "low"
//          + Add stock: pick an item from Rates › Other items, how many → saved.
//          The first time for an item it asks "How many are on the rig now?" (like the pipes).
//   item:  left now, Add stock, Count now (the real count; the difference is saved), Warn below,
//          entries (owner deletes a wrong one).
// Final bills take items out by themselves (otherStockMath.js). Work (Collar, Welding …) is never counted.
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { isOwnerOrLocal, rigById, visibleRigs } from '../../cloud/access.js';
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
import { dealerLine } from '../dealers/dealerPick.js';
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
 * Other items all use it). First time for an item: how many are on the rig now.
 * `withCancel: false` hides Cancel (Add purchase has its own ✕).
 */
export function addForm(app, { rigId, sheet, counted, onDone, fixedKey = null, withCancel = true, dealer: startDealer = '', onDealer }) {
    const items = pickable(app, counted);
    let key = fixedKey || null;
    let qty = 0;
    const dateIn = input('oiDate', { type: 'date', value: todayYmd(), max: todayYmd() });
    const costIn = input('oiCost', { type: 'number', inputmode: 'numeric', min: '0', step: '1', placeholder: 'Optional' });
    const billIn = input('oiBill', { type: 'text', maxlength: '30', placeholder: 'Optional' });
    const totalEl = el('strong');
    const box = el('div', { class: 'oi-add' });
    // From which shop and how it is paid: the same two parts as pipes, bits and hammers (22 Dec 2026).
    const cost = () => Math.max(0, Math.round(Number(costIn.value) || 0));
    const from = dealerLine(app, { value: startDealer, kind: 'item', onChange: (x) => { pay.refresh(); onDealer?.(x); } });
    const pay = payPart(app, { id: 'oi', total: () => Math.round(cost() * qty), dealer: () => from.value(), rig: () => cashRig(rigId) });
    const showTotal = () => { const c = cost(); totalEl.textContent = c && qty ? `${qty} × ${inr(c)} = ${inr(c * qty)}` : ''; pay.refresh(); pay.el.hidden = !(c && qty); };
    costIn.addEventListener('input', showTotal);
    const paint = () => {
        const it = items.find((x) => x.key === key);
        const isNew = it && !counted.some((c) => c.key === key);
        const since = counted.find((c) => c.key === key)?.since;
        if (since) { dateIn.min = since; if (dateIn.value < since) dateIn.value = since; } else dateIn.removeAttribute('min');
        if (it && !isNew && !costIn.value) costIn.value = String(lastItemCost(key));
        // type the number (owner, 19 Dec 2026), − / + for one more or less
        const q = it ? countBox('oiQty', { value: qty, max: 100000, decimal: it.unit === 'ft', after: () => unitText(it.unit), label: isNew ? `${many(it)} on the rig now` : `${many(it)} bought`, onChange: (v) => { qty = v; showTotal(); } }) : null;
        box.replaceChildren(...[
            it && !isNew ? el('div', { class: 'sh-lab', text: 'BOUGHT FROM' }) : null,
            it && !isNew ? from.el : null,
            fixedKey ? null : el('div', { class: 'sh-lab', text: 'WHICH ITEM' }),
            fixedKey ? null : items.length
                ? el('div', { class: 'sh-chips is-wrap' }, items.map((x) => el('button', { type: 'button', class: `sh-chip${x.key === key ? ' is-dark' : ''}`, text: x.name, onclick: () => { key = x.key; qty = 0; costIn.value = ''; billIn.value = ''; sheet.say(''); paint(); } })))
                : el('p', { class: 'sh-note', text: 'Add your items in Rates › Other items first (End cap, MS pipe …).' }),
            it ? el('div', { class: 'sh-lab', text: isNew ? `HOW MANY ${many(it).toUpperCase()} ARE ON THE RIG NOW?` : `HOW MANY ${many(it).toUpperCase()} BOUGHT?` }) : null,
            q ? q.el : null,
            it && isNew ? el('small', { class: 'df-per', text: 'Count them once. Then add what you buy; final bills take out by themselves.' }) : null,
            it && !isNew ? el('div', { class: 'sh-lab', text: `COST PER ${it.unit === 'ft' ? 'FT' : it.unit === 'set' ? 'SET' : 'PIECE'}` }) : null,
            it && !isNew ? el('div', { class: 'sh-box' }, [el('span', { class: 'sh-rs', text: '₹' }), costIn]) : null,
            it && !isNew ? el('div', { class: 'oi-total' }, [totalEl]) : null,
            it && !isNew ? el('div', { class: 'lg-half' }, [
                el('div', {}, [el('label', { class: 'lg-lab', for: 'oiBill', text: 'Bill no.' }), billIn]), el('div', {}, [el('label', { class: 'lg-lab', for: 'oiDate', text: 'Date' }), dateIn])
            ]) : null,
            it && !isNew ? pay.el : null,
            el('div', { class: 'df-acts' }, [
                withCancel ? btn('Cancel', { onclick: () => { sheet.say(''); onDone(); } }) : null,
                it ? btn(isNew ? 'Save' : 'Save stock', { kind: 'pri', ic: 'check', cls: 'oi-save', onclick: () => saveIt(it, isNew, q) }) : null
            ].filter(Boolean))
        ].filter(Boolean));
        showTotal();
        paintIcons();
    };
    const saveIt = (it, isNew, q) => {
        const buyId = isNew ? null : newBuyId();
        const n = q.input.value === '' ? '' : q.value();
        const paid = isNew || !(cost() > 0) ? { payLater: false, cash: [], text: '' } : pay.entries({ date: dateIn.value, note: `${qtyText(Number(n) || 0, it.unit)} × ${it.name}${from.value() ? ` · ${from.value()}` : ''}`, cat: ITEM_CAT, buyId });
        const res = makeItemEntry({ kind: isNew ? 'opening' : 'purchase', name: it.name, unit: it.unit, qty: n, cost: isNew ? 0 : costIn.value, day: isNew ? todayYmd() : dateIn.value, rigId,
            ...(isNew ? {} : { dealer: cleanName(from.value()), payLater: paid.payLater, buyId, billNo: billIn.value }) });
        if (res.error) { sheet.say(res.error); q.input.focus(); return; }
        if (paid.error) { sheet.say(paid.error); return; }
        if (!savePurchase(app, STORAGE_KEYS.stock, [res.entry], paid.cash)) return;
        sheet.say(`${it.name}: ${isNew ? `${qtyText(res.entry.qty, it.unit)} on the rig now` : `${qtyText(res.entry.qty, it.unit)} added`}.${paid.text ? ` ${paid.text}.` : ''}`, true);
        changed();
        onDone();
    };
    paint();
    return box;
}

/** One item: left now, Add stock, Count now, Warn below, entries. */
export function openItem(app, { rigId = null, key }) {
    const sheet = openSheet({ title: 'Other items', ic: 'package', onClose: () => window.removeEventListener('drillrig:stock-changed', render) });
    let mode = null; // 'add' | 'count'
    let countBx = null; // countBox of "How many are there now?"
    let editId = null; // ✏️ on an entry (19 Dec 2026): that entry's small form is open
    const lowIn = input('oiLow', { type: 'number', inputmode: 'decimal', min: '0', step: '1', placeholder: 'e.g. 5' });

    /** ✏️ an entry: how many (and the cost of a purchase), the date. Saves over the same entry. */
    function entryEdit(e, it) {
        const minus = e.kind === 'adjust';
        const q = minus
            ? { input: input(`oiEq${e.id.slice(-6)}`, { type: 'number', inputmode: 'decimal', step: 'any', 'data-pad': 'signed', value: String(e.qty), 'aria-label': 'Count change' }) }
            : countBox(`oiEq${e.id.slice(-6)}`, { value: e.qty, max: 100000, decimal: it.unit === 'ft', after: () => unitText(it.unit), label: 'How many' });
        const cost = e.kind === 'purchase' ? input(`oiEc${e.id.slice(-6)}`, { type: 'number', inputmode: 'numeric', min: '0', step: '1', value: e.cost ? String(e.cost) : '', placeholder: 'Optional' }) : null;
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
        const saveCount = () => {
            if (!countBx || countBx.input.value === '') { sheet.say('Enter how many are there now.'); return; }
            const real = countBx.value();
            const res = makeItemEntry({ kind: 'adjust', name: it.name, unit: it.unit, qty: Math.round((real - it.balance) * 10) / 10, day: todayYmd(), rigId, note: 'Counted' });
            if (res.error) { sheet.say(res.error); return; }
            if (!save(app, [res.entry, ...readStock()])) return;
            mode = null;
            sheet.say(`${it.name}: ${qtyText(real, it.unit)} now.`, true);
            changed();
        };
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
            mode === 'add' ? addForm(app, { rigId, sheet, counted: list, fixedKey: key, onDone: () => { mode = null; render(); } }) : null,
            mode === 'count' ? el('div', { class: 'oi-add' }, [
                el('div', { class: 'sh-lab', text: 'HOW MANY ARE THERE NOW?' }),
                (countBx = countBox('oiCount', { value: Math.max(0, it.balance), max: 100000, decimal: it.unit === 'ft', after: () => unitText(it.unit), label: 'How many are there now' })).el,
                el('small', { class: 'df-per', text: 'Count them on the rig. The difference is saved (damaged, lost or found).' }),
                el('div', { class: 'df-acts' }, [btn('Cancel', { onclick: () => { mode = null; sheet.say(''); render(); } }), btn('Save', { kind: 'pri', ic: 'check', cls: 'oi-count-save', onclick: saveCount })])
            ]) : null,
            !mode ? el('div', { class: 'df-acts' }, [
                btn('Count now', { kind: 'soft', ic: 'pencil', onclick: () => { mode = 'count'; render(); countBx?.input.focus(); } }),
                btn('Add stock', { kind: 'pri', ic: 'plus', onclick: () => { mode = 'add'; render(); } })
            ]) : null,
            // the warn level is in the company profile: the owner sets it (like the pipe alert levels)
            isOwnerOrLocal() ? el('div', { class: 'sh-lab', text: 'WARN WHEN BELOW' }) : null,
            isOwnerOrLocal() ? el('div', { class: 'sh-box' }, [lowIn, btn('Save', { kind: 'soft', cls: 'oi-low-save', onclick: saveLow })]) : null,
            el('div', { class: 'sh-lab', text: 'ENTRIES' }),
            el('div', { class: 'dp-fills' }, it.entries.slice(0, 40).flatMap((e) => [el('div', { class: 'dp-fill' }, [
                el('span', { class: 'dp-tx' }, [el('strong', { text: `${isMove(e) ? moveName(e) : ITEM_KINDS[e.kind] || e.kind} · ${shortDate(e.day)}` }), e.amount || e.note ? el('small', { text: [e.amount ? `${qtyText(e.qty, it.unit)} × ${inr(e.cost)} = ${inr(e.amount)}` : '', e.note].filter(Boolean).join(' · ') }) : null]),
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
