// Other items stock (owner, 18 Dec 2026): things from Rates › Other items that are kept on the rig
// (End cap, MS pipe, PVC pipe …). Worked out, never stored:
//   balance = (on the rig at the start + bought + count changes) − qty on FINAL bills of that rig,
//   counting only bills dated on/after the item's first entry (like the casing pipes).
// Work, not things (Collar, Welding, Transport, Motor fitting …) is never counted.
//
// Entries live in the same list as the pipe entries (kind 'stock' in the cloud), as
// { type: 'item', kind: 'opening' | 'purchase' | 'adjust', key, name, unit, qty, day, rigId?, note }.
// They keep their date in `day`, not `date`, so the pipe maths (and older app versions, which only
// read entries with a `date`) never count them.
import { billDay, buyMarks } from './stockMath.js';
import { PVC5_NAME } from '../../core/boreSize.js';
import { ourPipe } from '../../core/hired.js';

export const ITEM_KINDS = { opening: 'On the rig at the start', purchase: 'Bought', adjust: 'Count changed' };
/** Work, not things: never kept in stock. */
const WORK_RE = /\b(collar|weld|welding|transport|labou?r|fitting|charge|charges|service|cleaning|flushing|lowering|installation|fixing)\b/i;

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const r1 = (n) => Math.round(n * 10) / 10;
export const itemKey = (name) => String(name || '').trim().toLowerCase();
export const isWork = (name) => WORK_RE.test(String(name || ''));
export const isItemEntry = (e) => e?.type === 'item' && Boolean(itemKey(e.key || e.name));

/** A new item stock entry. qty: whole or decimal (ft items), minus only for 'adjust'. */
export function makeItemEntry({ kind, name, unit = 'nos', qty, day, rigId, note, cost, dealer, payLater, buyId, billNo }, now = new Date()) {
    if (!ITEM_KINDS[kind]) return { error: 'Choose bought or count change.' };
    const n = String(name || '').trim().slice(0, 60);
    if (!n) return { error: 'Choose the item.' };
    if (isWork(n)) return { error: `${n} is work, not a thing kept on the rig: it is not counted.` };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(day || ''))) return { error: 'Choose a date.' };
    const q = Number(qty);
    if (qty === '' || qty === null || qty === undefined || !Number.isFinite(q)) return { error: 'Enter how many.' };
    if (kind !== 'adjust' && q < 0) return { error: 'How many cannot be minus.' };
    if (kind === 'purchase' && q === 0) return { error: 'Enter how many you bought.' };
    if (kind === 'adjust' && q === 0) return { error: 'The count is the same: nothing to change.' };
    if (Math.abs(q) > 100000) return { error: 'That is more than 1,00,000 — please check.' };
    const entry = {
        id: `stk_${now.getTime()}_${Math.floor(Math.random() * 1e6)}`,
        type: 'item',
        kind,
        key: itemKey(n),
        name: n,
        unit: ['ft', 'nos', 'set'].includes(unit) ? unit : 'nos',
        qty: r1(q),
        day,
        note: String(note || '').trim().slice(0, 200),
        createdAt: now.toISOString()
    };
    if (rigId) entry.rigId = rigId;
    if (kind === 'purchase') Object.assign(entry, buyMarks({ dealer, payLater, buyId, billNo }));
    // a purchase may carry its cost per piece (optional, 19 Dec 2026): amount = qty × cost
    const c = Math.round(Number(cost) || 0);
    if (kind === 'purchase' && c > 0) { entry.cost = c; entry.amount = Math.round(c * entry.qty); }
    return { entry };
}

/** How many of an item a final bill used (an item row with no qty counts as 1). */
export function billQty(bill, key) {
    let q = 0;
    if (key === itemKey(PVC5_NAME) && !ourPipe(bill, 'pvc5')) return 0; // the 5" pipe was the hired rig's
    for (const it of Array.isArray(bill?.snapshot?.extraItems) ? bill.snapshot.extraItems : []) {
        if (itemKey(it?.name) !== key) continue;
        const qty = num(it.qty);
        const amount = num(it.amount) || (qty > 0 ? qty * num(it.rate) : num(it.rate));
        if (amount <= 0) continue; // the bill engine drops rows with no amount
        q += qty > 0 ? qty : 1;
    }
    return q;
}

/**
 * Each counted item of a rig (null = all): [{ key, name, unit, in, used, usedMonth, balance, since, entries }],
 * name order. month 'YYYY-MM' for usedMonth.
 */
export function itemStock({ entries = [], bills = [], rigId = null, rigOf = (x) => x?.rigId || null, month = '' } = {}) {
    const onRig = (x) => !rigId || rigOf(x) === rigId;
    const by = new Map();
    for (const e of Array.isArray(entries) ? entries : []) {
        if (!isItemEntry(e) || !onRig(e) || !/^\d{4}-\d{2}-\d{2}$/.test(String(e.day || ''))) continue;
        const key = itemKey(e.key || e.name);
        const cur = by.get(key) || { key, name: e.name, unit: e.unit || 'nos', in: 0, used: 0, usedMonth: 0, since: e.day, entries: [] };
        cur.in += num(e.qty);
        if (e.day < cur.since) cur.since = e.day;
        cur.entries.push(e);
        by.set(key, cur);
    }
    const out = [...by.values()];
    if (!out.length) return out;
    for (const b of Array.isArray(bills) ? bills : []) {
        if (!b || b.deleted || (b.snapshot?.docType || 'QUOTATION') !== 'INVOICE' || !onRig(b)) continue;
        const day = billDay(b);
        if (!day) continue;
        for (const it of out) {
            if (day < it.since) continue;
            const q = billQty(b, it.key);
            if (!q) continue;
            it.used += q;
            it.times = (it.times || 0) + 1;
            if (month && day.startsWith(month)) it.usedMonth += q;
        }
    }
    for (const it of out) {
        it.in = r1(it.in);
        it.used = r1(it.used);
        it.usedMonth = r1(it.usedMonth);
        it.balance = r1(it.in - it.used);
        it.entries.sort((a, b) => String(b.day).localeCompare(String(a.day)) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    }
    const often = (x) => (x.times || 0) + x.entries.length; // most used first (owner, 25 Dec 2026)
    return out.sort((a, b) => often(b) - often(a) || a.name.localeCompare(b.name));
}

/** Items at or below their warn level (lows: { key: n }), or below 0. */
export function lowItems(list, lows = {}) {
    return (list || []).filter((it) => it.balance < 0 || (num(lows?.[it.key]) > 0 && it.balance <= num(lows[it.key])));
}

/** "12" / "6.5 ft" / "3 set" */
export const qtyText = (q, unit) => `${r1(num(q)).toLocaleString('en-IN')}${unit && unit !== 'nos' ? ` ${unit}` : ''}`;
