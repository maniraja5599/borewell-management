// Bits & hammers bought like a bill (owner pick P1, 15 Dec 2026): one distributor, one date, many
// items, one total, Paid now / Pay later. Brand (company) decides how long a bit lasts; the
// distributor decides the price. No new record kind: each item is a tool record with
// `from` (distributor), `buyId` (the bill) and `payLater`; a Paid-now bill is one Expenses entry
// (cash, category "Bits & hammers", `dealer`); paying a due later is the same kind of entry with
// `dealerPay: true`. Due = items bought on Pay later − dues paid.
import { makeTool } from './toolsMath.js';
import { todayYmd } from '../workers/workersMath.js';

export const TOOL_CAT = { key: 'bits_hammers', label: 'Bits & hammers' };

const clean = (v) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, 60);
const same = (a, b) => clean(a).toLowerCase() === clean(b).toLowerCase() && clean(a) !== '';
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** "Balaji Traders" → "BT". */
export function initials(name) {
    const w = clean(name).split(' ').filter(Boolean);
    if (!w.length) return '?';
    return (w.length === 1 ? w[0].slice(0, 2) : w[0][0] + w[1][0]).toUpperCase();
}

const COLORS = ['#16a34a', '#7c3aed', '#0369a1', '#b45309', '#be123c', '#0f766e', '#4338ca', '#a16207'];
/** Same colour for a name on every phone. */
export function nameColor(name) {
    let h = 0;
    for (const ch of clean(name).toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return COLORS[h % COLORS.length];
}

/**
 * Distributor / shop names, most recently used first: bits & hammers (`from`), pipe purchases
 * (their shop, kept in the note) and the owner's saved list (with phone numbers).
 */
export function dealerNames({ tools = [], stock = [], saved = [] } = {}) {
    const last = new Map();
    const add = (name, day) => {
        const n = clean(name);
        if (!n) return;
        const k = n.toLowerCase();
        const cur = last.get(k);
        if (!cur || String(day || '') > cur.day) last.set(k, { name: cur?.name || n, day: String(day || '') });
    };
    for (const t of tools) if (t?.from) add(t.from, t.purchasedOn);
    for (const e of stock) if (e?.type === 'purchase' && e.note) add(e.note, e.date);
    for (const d of saved) if (d?.name) add(d.name, '');
    return [...last.values()].sort((a, b) => b.day.localeCompare(a.day) || a.name.localeCompare(b.name)).map((x) => x.name);
}

/** Last price of a brand's bit / hammer: [{ dealer, price, date }] cheapest first (one per distributor). */
export function lastPrices(tools, { kind = 'bit', size = '6.5', brand = '' } = {}) {
    const by = new Map();
    for (const t of tools || []) {
        if (!t || t.tool !== kind || (t.size || '6.5') !== size || !same(t.brand, brand) || !(num(t.price) > 0)) continue;
        const d = clean(t.from) || '';
        const k = d.toLowerCase();
        const cur = by.get(k);
        const day = String(t.purchasedOn || '');
        if (!cur || day > cur.date) by.set(k, { dealer: d, price: num(t.price), date: day });
    }
    return [...by.values()].sort((a, b) => a.price - b.price || b.date.localeCompare(a.date));
}

/** Price to fill in: last one at this distributor, else the last one anywhere. */
export function suggestPrice(tools, { kind, size, brand, dealer }) {
    const rows = lastPrices(tools, { kind, size, brand });
    const here = rows.find((r) => same(r.dealer, dealer));
    if (here) return here.price;
    const newest = [...rows].sort((a, b) => b.date.localeCompare(a.date))[0];
    return newest ? newest.price : null;
}

/** The newest thing bought from a distributor: { date, brand, kind, price } or null. */
export function lastFrom(tools, dealer) {
    let best = null;
    for (const t of tools || []) {
        if (!t || !same(t.from, dealer)) continue;
        if (!best || String(t.purchasedOn || '') > String(best.purchasedOn || '')) best = t;
    }
    return best ? { date: best.purchasedOn || '', brand: best.brand || '', kind: best.tool, price: num(best.price) } : null;
}

/** Still to pay a distributor (Pay later items − dues paid). Never below 0. */
export function dueOf(dealer, { tools = [], cash = [] } = {}) {
    const bought = tools.filter((t) => t?.payLater && same(t.from, dealer)).reduce((s, t) => s + num(t.price), 0);
    const paid = cash.filter((e) => e?.dealerPay && same(e.dealer, dealer)).reduce((s, e) => s + num(e.amount), 0);
    return Math.max(0, Math.round(bought - paid));
}

/** One distributor this year: counts and money (bits & hammers + pipes from the same shop). */
export function dealerYear(dealer, { tools = [], stock = [], cash = [], year = todayYmd().slice(0, 4) } = {}) {
    const inYear = (d) => String(d || '').startsWith(year);
    const mine = tools.filter((t) => t && same(t.from, dealer) && inYear(t.purchasedOn));
    const pipes = stock.filter((e) => e?.type === 'purchase' && same(e.note, dealer) && inYear(e.date));
    const pipeCount = pipes.reduce((s, e) => s + num(e.casing1Pipes) + num(e.casing2Pipes), 0);
    return {
        bits: mine.filter((t) => t.tool === 'bit').length,
        hammers: mine.filter((t) => t.tool === 'hammer').length,
        pipes: pipeCount,
        total: Math.round(mine.reduce((s, t) => s + num(t.price), 0) + pipes.reduce((s, e) => s + num(e.amount), 0)),
        due: dueOf(dealer, { tools, cash })
    };
}

export const billTotal = (items) => Math.round((items || []).reduce((s, x) => s + (num(x.price) || 0), 0));

/** "2 bits, 1 hammer". */
export function itemsText(items) {
    const b = (items || []).filter((x) => x.tool === 'bit').length;
    const h = (items || []).filter((x) => x.tool === 'hammer').length;
    return [b ? `${b} bit${b === 1 ? '' : 's'}` : null, h ? `${h} hammer${h === 1 ? '' : 's'}` : null].filter(Boolean).join(', ');
}

/**
 * Check one item before it goes into the bill (same rules as one purchase, and no Bit ID twice
 * in the bill). Returns { tool } or { error }.
 */
export function checkItem(item, { dealer, date, rigId, tools = [], items = [], now = new Date() } = {}) {
    // items in the bill have no id yet: give them one so the "already in your list" check sees them
    const inBill = items.map((x, i) => ({ ...x, id: x.id || `bill_item_${i}`, status: x.status || 'active' }));
    return makeTool({ ...item, from: dealer, purchasedOn: date, rigId }, { tools: [...inBill, ...tools], now });
}

/**
 * The whole bill → tool records (+ nothing else). Returns { tools, buyId } or { error }.
 * Pay later needs the distributor (that is who we owe).
 */
export function makeBuy({ dealer, date, items, payLater = false, rigId }, { tools = [], now = new Date() } = {}) {
    const d = clean(dealer);
    if (!items?.length) return { error: 'Add a bit or a hammer first.' };
    if (payLater && !d) return { error: 'Choose who you bought from (you pay them later).' };
    if (date && date > todayYmd(now)) return { error: 'The date cannot be in the future.' };
    const buyId = `buy_${now.getTime()}_${Math.random().toString(36).slice(2, 7)}`;
    const out = [];
    for (let i = 0; i < items.length; i++) {
        const at = new Date(now.getTime() + i); // distinct ids / times
        const r = makeTool({ ...items[i], from: d, purchasedOn: date, rigId, buyId, payLater }, { tools: [...out, ...tools], now: at });
        if (r.error) return { error: r.error };
        out.push(r.tool);
    }
    return { tools: out, buyId };
}

/** Medal list: brands of one kind + size from finished ones, best ₹ per foot first, with the cheapest distributor. */
export function bestValue(stats, tools, kind, size = '6.5') {
    return (stats || []).map((s) => {
        const cheap = lastPrices(tools, { kind, size, brand: s.brand }).filter((r) => r.dealer)[0] || null;
        return { ...s, cheapest: cheap ? cheap.dealer : null };
    });
}

// Distributor phone (owner pick 4-B: managers may add it too). Company settings are owner-only on the
// server, so the number lives on that distributor's bits / hammers (`fromPhone`), which managers can save.
export function dealerPhone(tools, dealer) {
    let best = null;
    for (const t of tools || []) {
        if (!t?.fromPhone || !same(t.from, dealer)) continue;
        if (!best || String(t.updatedAt || '') > String(best.updatedAt || '')) best = t;
    }
    return best ? best.fromPhone : '';
}

/** Every tool from this distributor gets the number. Returns { tools } or { error }. */
export function setDealerPhone(tools, dealer, phone, now = new Date()) {
    const p = String(phone || '').replace(/[^\d+]/g, '').slice(0, 15);
    if (p && p.replace(/\D/g, '').length < 10) return { error: 'Enter a 10-digit mobile number.' };
    const at = now.toISOString();
    return { tools: (tools || []).map((t) => (t && same(t.from, dealer) ? { ...t, fromPhone: p, updatedAt: at } : t)) };
}

// Deleting a bit / hammer that was in a Paid-now bill (owner Q5, 15 Dec 2026): the app asks
// "delete with the expense, or only here?". The bill's Expenses entry covers the whole bill, so
// only this item's price comes off it (the entry goes when nothing is left).
export function linkedExpense(cash, tool) {
    if (!tool?.buyId) return null;
    return (cash || []).find((e) => e && e.buyId === tool.buyId && !e.dealerPay && num(e.amount) > 0) || null;
}

/** Returns { remove: true } or { entry } with the amount lowered. */
export function takeOffExpense(entry, price, now = new Date()) {
    const left = Math.round(num(entry.amount) - num(price));
    if (left <= 0) return { remove: true };
    return { entry: { ...entry, amount: left, updatedAt: now.toISOString() } };
}
