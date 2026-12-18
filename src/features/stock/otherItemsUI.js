// Stock → Other items (owner, 18 Dec 2026): End cap, MS pipe, PVC pipe … kept on the rig.
//   page:  one line per counted item, the number left big, "used N this month" / "low"
//          + Add stock: pick an item from Rates › Other items, how many → saved.
//          The first time for an item it asks "How many are on the rig now?" (like the pipes).
//   item:  left now, Add stock, Count now (the real count; the difference is saved), Warn below,
//          entries (owner deletes a wrong one).
// Final bills take items out by themselves (otherStockMath.js). Work (Collar, Welding …) is never counted.
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { isOwnerOrLocal } from '../../cloud/access.js';
import { billRigId } from '../team/rigFilter.js';
import { el, btn, input, openSheet } from '../../ui/sheet.js';
import { paintIcons } from '../../ui/icon.js';
import { todayYmd } from '../workers/workersMath.js';
import { shortDate } from '../tools/toolsMath.js';
import { itemStock, lowItems, makeItemEntry, itemKey, isWork, qtyText, ITEM_KINDS } from './otherStockMath.js';

const readStock = () => storage.getList(STORAGE_KEYS.stock) || [];
const save = (app, list) => (app?.saveToStorage ? app.saveToStorage(STORAGE_KEYS.stock, list) : (storage.setList(STORAGE_KEYS.stock, list), true));
const changed = () => window.dispatchEvent(new CustomEvent('drillrig:stock-changed'));
const month = () => todayYmd().slice(0, 7);

/** Warn levels per item key, in the company profile (the owner sets them). */
export const itemLows = (app) => (app?.brand?.stockItemLow && typeof app.brand.stockItemLow === 'object' ? app.brand.stockItemLow : {});

export function itemsFor(app, rigId) {
    const list = itemStock({ entries: readStock(), bills: app.history || [], rigId, rigOf: billRigId, month: month() });
    return { list, low: lowItems(list, itemLows(app)) };
}

/** Items that can be counted: Rates › Other items (and items on bills), not work. */
function pickable(app, counted) {
    const out = new Map();
    for (const it of counted) out.set(it.key, { name: it.name, unit: it.unit });
    for (const p of app.getExtraItemPresets?.() || []) {
        if (!isWork(p.name) && !out.has(itemKey(p.name))) out.set(itemKey(p.name), { name: p.name, unit: p.unit === 'ft' ? 'ft' : p.unit || 'nos' });
    }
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

/** Pick an item and how many. First time for an item: how many are on the rig now. */
function addForm(app, { rigId, sheet, counted, onDone, fixedKey = null }) {
    const items = pickable(app, counted);
    let key = fixedKey || null;
    const qtyIn = input('oiQty', { type: 'number', inputmode: 'decimal', min: '0', step: '1', placeholder: 'e.g. 10' });
    const dateIn = input('oiDate', { type: 'date', value: todayYmd(), max: todayYmd() });
    const box = el('div', { class: 'oi-add' });
    const paint = () => {
        const it = items.find((x) => x.key === key);
        const isNew = it && !counted.some((c) => c.key === key);
        const since = counted.find((c) => c.key === key)?.since;
        if (since) { dateIn.min = since; if (dateIn.value < since) dateIn.value = since; } else dateIn.removeAttribute('min');
        box.replaceChildren(...[
            fixedKey ? null : el('div', { class: 'sh-lab', text: 'WHICH ITEM' }),
            fixedKey ? null : items.length
                ? el('div', { class: 'sh-chips is-wrap' }, items.map((x) => el('button', { type: 'button', class: `sh-chip${x.key === key ? ' is-dark' : ''}`, text: x.name, onclick: () => { key = x.key; sheet.say(''); paint(); } })))
                : el('p', { class: 'sh-note', text: 'Add your items in Rates › Other items first (End cap, MS pipe …).' }),
            it ? el('div', { class: 'sh-lab', text: isNew ? `HOW MANY ${it.name.toUpperCase()} ARE ON THE RIG NOW?` : `HOW MANY ${it.name.toUpperCase()} BOUGHT?` }) : null,
            it ? el('div', { class: 'sh-box' }, [qtyIn, el('small', { class: 'sh-hint', text: it.unit === 'ft' ? 'ft' : it.unit === 'set' ? 'sets' : 'nos' })]) : null,
            it && isNew ? el('small', { class: 'df-per', text: 'Count them once. Then add what you buy; final bills take out by themselves.' }) : null,
            it && !isNew ? el('div', { class: 'sh-lab', text: 'DATE' }) : null,
            it && !isNew ? el('div', { class: 'sh-box' }, [dateIn]) : null,
            el('div', { class: 'df-acts' }, [
                btn('Cancel', { onclick: () => { sheet.say(''); onDone(); } }),
                it ? btn(isNew ? 'Save' : 'Save stock', { kind: 'pri', ic: 'check', cls: 'oi-save', onclick: () => saveIt(it, isNew) }) : null
            ].filter(Boolean))
        ].filter(Boolean));
        paintIcons();
    };
    const saveIt = (it, isNew) => {
        const res = makeItemEntry({ kind: isNew ? 'opening' : 'purchase', name: it.name, unit: it.unit, qty: qtyIn.value, day: isNew ? todayYmd() : dateIn.value, rigId });
        if (res.error) { sheet.say(res.error); qtyIn.focus(); return; }
        if (!save(app, [res.entry, ...readStock()])) return;
        sheet.say(`${it.name}: ${isNew ? `${qtyText(res.entry.qty, it.unit)} on the rig now` : `${qtyText(res.entry.qty, it.unit)} added`}.`, true);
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
    const countIn = input('oiCount', { type: 'number', inputmode: 'decimal', min: '0', step: '1' });
    const lowIn = input('oiLow', { type: 'number', inputmode: 'decimal', min: '0', step: '1', placeholder: 'e.g. 5' });

    function render() {
        const { list } = itemsFor(app, rigId);
        const it = list.find((x) => x.key === key);
        if (!it) { sheet.close(); return; }
        const lows = itemLows(app);
        lowIn.value = lows[key] ? String(lows[key]) : '';
        sheet.setSub(it.name);
        const saveCount = () => {
            const real = Number(countIn.value);
            if (countIn.value === '' || !Number.isFinite(real) || real < 0) { sheet.say('Enter how many are there now.'); return; }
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
                el('div', { class: 'sh-box' }, [countIn]),
                el('small', { class: 'df-per', text: 'Count them on the rig. The difference is saved (damaged, lost or found).' }),
                el('div', { class: 'df-acts' }, [btn('Cancel', { onclick: () => { mode = null; sheet.say(''); render(); } }), btn('Save', { kind: 'pri', ic: 'check', cls: 'oi-count-save', onclick: saveCount })])
            ]) : null,
            !mode ? el('div', { class: 'df-acts' }, [
                btn('Count now', { kind: 'soft', ic: 'pencil', onclick: () => { mode = 'count'; countIn.value = ''; render(); countIn.focus(); } }),
                btn('Add stock', { kind: 'pri', ic: 'plus', onclick: () => { mode = 'add'; render(); } })
            ]) : null,
            // the warn level is in the company profile: the owner sets it (like the pipe alert levels)
            isOwnerOrLocal() ? el('div', { class: 'sh-lab', text: 'WARN WHEN BELOW' }) : null,
            isOwnerOrLocal() ? el('div', { class: 'sh-box' }, [lowIn, btn('Save', { kind: 'soft', cls: 'oi-low-save', onclick: saveLow })]) : null,
            el('div', { class: 'sh-lab', text: 'ENTRIES' }),
            el('div', { class: 'dp-fills' }, it.entries.slice(0, 40).map((e) => el('div', { class: 'dp-fill' }, [
                el('span', { class: 'dp-tx' }, [el('strong', { text: `${ITEM_KINDS[e.kind] || e.kind} · ${shortDate(e.day)}` }), e.note ? el('small', { text: e.note }) : null]),
                el('span', { class: 'dp-amt' }, [el('b', { text: `${e.kind === 'adjust' && e.qty > 0 ? '+' : ''}${qtyText(e.qty, it.unit)}` })]),
                isOwnerOrLocal() ? el('button', { type: 'button', class: 'oi-del', 'aria-label': 'Delete this entry', text: '✕', onclick: () => app.confirmDeleteModal?.({
                    title: 'Delete this entry?', subtitle: 'Only if it was added by mistake', itemLabel: `${it.name} · ${ITEM_KINDS[e.kind] || e.kind} · ${shortDate(e.day)}`,
                    message: 'The count changes at once.', confirmBtnLabel: 'Delete',
                    onConfirm: () => { save(app, readStock().filter((x) => x.id !== e.id)); changed(); }
                }) }) : null
            ].filter(Boolean))))
        ].filter(Boolean));
        paintIcons();
    }
    window.addEventListener('drillrig:stock-changed', render);
    render();
}
