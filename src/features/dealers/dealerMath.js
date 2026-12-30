// Dealers (owner, 22 Dec 2026, canvas "Rigs, staff and dealers" L3–L6): one list of every shop we buy
// from — pipes, bits, hammers, other items — with what we still owe and a ledger for each.
// Pure functions: no DOM, no storage. Record kind 'dealer' (SQL 0045), id made from the name, so the
// same shop added on two phones is one record:
//   { id, name, names: [older names], phone, place, gst, sells: [DEALER_KINDS key], hidden, opening: { amount, date }, createdAt, updatedAt }
// Purchases stay where they always were (nothing is copied, no old record changes):
//   tools (bits, hammers)  `from`, purchasedOn, price, buyId, billNo, payLater
//   stock type 'purchase'  `dealer` (before Dec 2026 the shop was only in the note), date, amount
//   stock type 'item'      `dealer` (kind 'purchase'), day, amount
//   cash type 'diesel'     `bunk`, date, litres, amount. Pay later (23 Dec 2026): payLater, amount 0 and
//                          dueAmount = the bill, so it is spent money only on the day the bunk is paid
//   cash with `dealer`     dealerPay: true = money paid on what we owe; else the Paid-now expense of a purchase
// To pay = old balance + purchases marked payLater − dealerPay − refunds taken off (rec.fromDue).
// Part payment = the purchase is payLater and the part paid is a dealerPay entry on the same buyId.
// A purchase with no payLater mark is settled: this is what every record before this page meant.
import { hashString } from '../../cloud/syncPlan.js';
import { cleanMobile, mobileHelp } from '../../core/phone.js';
import { todayYmd } from '../workers/workersMath.js';

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
export const cleanName = (v) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
export const nameKey = (v) => cleanName(v).toLowerCase();
export const dealerId = (name) => `dlr_${hashString(nameKey(name)).replace(/[^a-z0-9]/gi, '_')}`;
const ymd = (v) => (/^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? String(v).slice(0, 10) : '');
const live = (x) => x && typeof x === 'object' && !x.deleted;
const arr = (x) => (Array.isArray(x) ? x : []);

export const KIND_WORDS = { pipe: ['pipe', 'pipes'], bit: ['bit', 'bits'], hammer: ['hammer', 'hammers'], ob: ['OB hammer', 'OB hammers'] };

/** What a dealer sells (owner, 23 Dec 2026, canvas "Dealers and reports" D2). ic = the 3D picture. */
export const DEALER_KINDS = [
    { key: 'pipe', label: 'Pipes', ic: 'cylinder' },
    { key: 'bit', label: 'Bits', ic: 'drill' },
    { key: 'hammer', label: 'Hammers', ic: 'hammer' },
    { key: 'spare', label: 'Spares, repair', ic: 'wrench' },
    { key: 'diesel', label: 'Diesel', ic: 'fuel' },
    { key: 'item', label: 'Other items', ic: 'package' }
];
const kindOf = (what) => (what === 'ob' ? 'hammer' : ['pipe', 'bit', 'hammer', 'diesel'].includes(what) ? what : 'item');
/** A dealer saved before 25 Dec 2026 with "Bits, hammers" sells both. */
const savedSells = (rec) => arr(rec?.sells).flatMap((k) => (k === 'tool' ? ['bit', 'hammer'] : [k]));
/** The bill of a diesel fill: paid at once, or what we owe the bunk for it. */
export const dieselCost = (e) => Math.max(0, Math.round(num(e?.amount) || (e?.payLater === true ? num(e.dueAmount) : 0)));

/** Name key → the dealer record that owns it (its name now, or an older name). The oldest record wins. */
export function nameIndex(dealers) {
    const by = new Map();
    const list = arr(dealers).filter((d) => live(d) && nameKey(d.name)).sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')) || String(a.id).localeCompare(String(b.id)));
    for (const d of list) if (!by.has(nameKey(d.name))) by.set(nameKey(d.name), d);
    for (const d of list) for (const n of arr(d.names)) if (nameKey(n) && !by.has(nameKey(n))) by.set(nameKey(n), d);
    return by;
}

/** Whose purchase a pipe / item entry is ('' = not written). */
export const stockDealer = (e) => cleanName(e?.dealer !== undefined ? e.dealer : e?.type === 'purchase' ? e.note : '');

/** Every purchase bill, items of one bill together: [{ key, name, date, rigId, billNo, later, amount, n: {…}, items: […] }]. */
export function purchaseBills({ tools = [], stock = [], cash = [] } = {}) {
    const by = new Map();
    const add = (key, name, date, x, amount, what, count, text) => {
        let b = by.get(key);
        // a bit moved to another rig stays in the bill of the rig it was bought for
        if (!b) { b = { key, name, date, rigId: x.rigLog?.[0]?.rigId || x.rigId || null, billNo: '', later: false, amount: 0, n: {}, items: [], at: String(x.createdAt || '') }; by.set(key, b); }
        b.amount += Math.max(0, Math.round(num(amount)));
        b.later = b.later || x.payLater === true;
        if (!b.billNo && x.billNo) b.billNo = String(x.billNo);
        if (count > 0) b.n[what] = (b.n[what] || 0) + count;
        if (text) b.items.push(text);
    };
    for (const t of arr(tools)) {
        if (!live(t) || !cleanName(t.from) || (t.tool !== 'bit' && t.tool !== 'hammer')) continue;
        add(t.buyId ? `${t.buyId}` : `t_${t.id}`, cleanName(t.from), ymd(t.purchasedOn), t, t.price, t.tool === 'hammer' && t.size === '9' ? 'ob' : t.tool, 1, [t.brand, t.code].filter(Boolean).join(' ') || t.tool);
    }
    for (const e of arr(stock)) {
        if (!live(e)) continue;
        const name = stockDealer(e);
        if (!name) continue;
        if (e.type === 'purchase') add(e.buyId || `s_${e.id}`, name, ymd(e.date), e, e.amount, 'pipe', num(e.casing1Pipes) + num(e.casing2Pipes), '');
        else if (e.type === 'item' && e.kind === 'purchase') add(e.buyId || `s_${e.id}`, name, ymd(e.day), e, e.amount, e.pipes ? 'pipe' : cleanName(e.name) || 'item', num(e.pipes || e.qty), ''); // 5" pipes: bought by the pipe
    }
    for (const e of arr(cash)) {
        if (!live(e) || e.type !== 'diesel' || e.source === 'vehicle' || !cleanName(e.bunk) || !dieselCost(e)) continue;
        const key = `d_${e.id}`;
        add(key, cleanName(e.bunk), ymd(e.date), e, dieselCost(e), 'diesel', num(e.litres), '');
        by.get(key).fill = e;
    }
    return [...by.values()];
}

/** "2 bits, 1 hammer" · "40 pipes" · "End cap × 6". */
export function billText(b) {
    const parts = Object.entries(b?.n || {}).map(([k, c]) => (k === 'diesel' && b.fill ? `${c.toLocaleString('en-IN')} L diesel` : KIND_WORDS[k] ? `${c} ${KIND_WORDS[k][c === 1 ? 0 : 1]}` : `${k} × ${c}`));
    return parts.join(', ') || 'Purchase';
}

/** Lines of one shop, not sorted: effect = what it does to the money we owe (+ more to pay, − less). */
function linesOf(book, { full = true } = {}) {
    const out = [];
    const op = Math.round(num(book.rec?.opening?.amount));
    if (full && op > 0) out.push({ kind: 'opening', date: ymd(book.rec.opening.date) || ymd(book.rec.createdAt), at: '', amount: op, effect: op });
    for (const b of book.bills) out.push({ kind: 'buy', date: b.date, at: b.at, amount: b.amount, effect: b.later ? b.amount : 0, bill: b, paidBy: book.paidNow.get(b.key) || null });
    for (const e of book.pays) out.push({ kind: 'pay', date: ymd(e.date), at: String(e.createdAt || ''), amount: Math.round(num(e.amount)), effect: -Math.round(num(e.amount)), entry: e });
    for (const r of book.refunds) out.push({ kind: 'refund', date: ymd(r.rec.resultOn), at: '', amount: Math.round(num(r.rec.amount)), effect: r.rec.fromDue === true ? -Math.round(num(r.rec.amount)) : 0, tool: r.tool, rec: r.rec });
    return out;
}

const emptyBook = (key, rec, name) => ({ key, rec, name, bills: [], pays: [], refunds: [], paidNow: new Map() });

/**
 * Everything of every shop in ONE pass over the lists (bulk: 20,000 tools / entries stay fast).
 * full = false: this person does not see the whole company (a manager), so the old balance, which
 * belongs to the company, is left out.
 * Returns [{ key, rec, name, phone, place, bills, pays, refunds, bought, paid, due, extra, kinds, last }]
 */
export function dealerBooks({ dealers = [], tools = [], stock = [], cash = [], saved = [], full = true, year = todayYmd().slice(0, 4) } = {}) {
    const names = nameIndex(dealers);
    const by = new Map();
    const bookOf = (raw) => {
        const k = nameKey(raw);
        if (!k) return null;
        const rec = names.get(k) || null;
        const key = rec ? rec.id : `n:${k}`;
        if (!by.has(key)) by.set(key, emptyBook(key, rec, rec ? cleanName(rec.name) : cleanName(raw)));
        return by.get(key);
    };
    for (const rec of new Set(names.values())) bookOf(rec.name);
    for (const s of arr(saved)) { const b = bookOf(s?.name); if (b && !b.savedPhone && s.phone) b.savedPhone = String(s.phone); }
    const billAt = new Map();
    for (const bill of purchaseBills({ tools, stock, cash })) {
        const b = bookOf(bill.name); b.bills.push(bill); billAt.set(bill.key, b);
        if (bill.fill && !bill.later) b.paidNow.set(bill.key, bill.fill);
    }
    for (const e of arr(cash)) {
        if (!live(e) || !(num(e.amount) > 0)) continue;
        if (e.dealerPay === true) bookOf(e.dealer)?.pays.push(e);
        else if (e.buyId && billAt.has(e.buyId)) billAt.get(e.buyId).paidNow.set(e.buyId, e);
    }
    let phoneAt = null;
    for (const t of arr(tools)) {
        if (!live(t)) continue;
        if (t.fromPhone && t.from) { // numbers saved on the bits before the dealer record existed
            const b = bookOf(t.from);
            if (b && (!b.toolPhone || String(t.updatedAt || '') > (phoneAt?.get(b) || ''))) { b.toolPhone = String(t.fromPhone); (phoneAt ||= new Map()).set(b, String(t.updatedAt || '')); }
        }
        for (const r of arr(t.dealerLog)) if (r && r.result === 'refund' && num(r.amount) > 0) bookOf(r.to || t.from)?.refunds.push({ tool: t, rec: r });
    }
    const out = [...by.values()];
    for (const b of out) {
        b.phone = String(b.rec?.phone || b.toolPhone || b.savedPhone || '');
        b.place = String(b.rec?.place || '');
        const lines = linesOf(b, { full });
        const net = lines.reduce((s, l) => s + l.effect, 0);
        b.due = Math.max(0, net);
        b.extra = Math.max(0, -net); // paid more than the bills (a bill deleted after paying it)
        Object.assign(b, yearTotals(lines, year));
        b.last = b.bills.reduce((m, x) => (x.date > m ? x.date : m), '');
        const kinds = {};
        for (const x of b.bills) for (const k of Object.keys(x.n)) kinds[k] = (kinds[k] || 0) + 1;
        b.kinds = Object.keys(kinds).sort((p, q) => kinds[q] - kinds[p]);
        // What they sell: chosen in Dealer details, and whatever was bought from them.
        const sells = new Set([...savedSells(b.rec), ...b.kinds.map(kindOf)]);
        b.sells = DEALER_KINDS.filter((k) => sells.has(k.key)).map((k) => k.key);
        b.most = b.kinds.length ? kindOf(b.kinds[0]) : b.sells[0] || ''; // bought most often from them: their picture
        b.hidden = b.rec?.hidden === true;
        // Last used = the last bill or payment; a dealer with none yet: the day it was added.
        b.used = [...b.bills, ...b.pays.map((e) => ({ date: ymd(e.date), at: String(e.createdAt || '') }))].reduce((m, x) => { const k = `${x.date}|${x.at || ''}`; return k > m ? k : m; }, '')
            || (b.rec?.createdAt ? `${todayYmd(new Date(b.rec.createdAt))}|${b.rec.createdAt}` : '');
    }
    return out.sort(byUsed);
}

/** The one used last comes first, everywhere (owner, 23 Dec 2026). */
export const byUsed = (a, b) => b.used.localeCompare(a.used) || a.name.localeCompare(b.name);

/** "Today" · "Yesterday" · "5 days ago" · "28 Nov" · "28 Nov 2025". */
export function usedText(day, today = todayYmd()) {
    if (!ymd(day)) return '';
    const n = Math.round((Date.parse(today) - Date.parse(ymd(day))) / 86400000);
    if (n >= 0 && n < 7) return n === 0 ? 'Today' : n === 1 ? 'Yesterday' : `${n} days ago`;
    const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${Number(day.slice(8, 10))} ${M[Number(day.slice(5, 7)) - 1]}${day.slice(0, 4) === today.slice(0, 4) ? '' : ` ${day.slice(0, 4)}`}`;
}

/** Bought · Paid · Bills of a year ('' = all). Paid = purchases paid at once + money paid later + old balance paid. */
export function yearTotals(lines, year = '') {
    const t = { bought: 0, paid: 0, count: 0 };
    for (const l of lines) {
        if (year && !l.date.startsWith(year)) continue;
        if (l.kind === 'buy') { t.bought += l.amount; t.count += 1; if (!l.effect) t.paid += l.amount; }
        else if (l.kind === 'pay') t.paid += l.amount;
    }
    return t;
}

/** The shop with this name (its name now or an older one), or null. */
export function findBook(books, name) {
    const k = nameKey(name);
    if (!k) return null;
    return books.find((b) => nameKey(b.name) === k) || books.find((b) => arr(b.rec?.names).some((n) => nameKey(n) === k)) || null;
}

/**
 * Ledger of one shop: { lines (newest first, `after` = to pay after that line), due, extra, oldest, years }.
 * oldest = the oldest bill still not fully paid (money paid clears the oldest first): { date, days }.
 */
export function dealerLedger(book, { full = true, today = todayYmd() } = {}) {
    const rank = { opening: 0, buy: 1, refund: 2, pay: 3 };
    const lines = linesOf(book, { full }).sort((a, b) => a.date.localeCompare(b.date) || rank[a.kind] - rank[b.kind] || a.at.localeCompare(b.at));
    let run = 0;
    for (const l of lines) { run += l.effect; l.after = run; }
    let left = lines.reduce((s, l) => s + Math.max(0, -l.effect), 0);
    let oldest = null;
    if (run > 0) {
        for (const l of lines) {
            if (l.effect <= 0) continue;
            if (left >= l.effect) { left -= l.effect; continue; }
            oldest = { date: l.date, days: l.date ? Math.max(0, Math.round((Date.parse(today) - Date.parse(l.date)) / 86400000)) : 0, opening: l.kind === 'opening' };
            break;
        }
    }
    const years = [...new Set(lines.map((l) => l.date.slice(0, 4)).filter(Boolean))].sort().reverse();
    lines.reverse();
    return { lines, due: Math.max(0, run), extra: Math.max(0, -run), oldest, years };
}

/** Search by name, older name, place or part of the number. */
export function matchDealer(book, q) {
    const s = nameKey(q);
    if (!s) return true;
    const digits = s.replace(/\D/g, '');
    return [book.name, book.place, ...arr(book.rec?.names)].some((x) => nameKey(x).includes(s)) || (digits.length >= 3 && book.phone.replace(/\D/g, '').includes(digits));
}

const GST_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/;

/** Check and build a dealer from the form. Only the name is a must. Returns { dealer } or { error }. */
export function makeDealer(input, { existing = null, was = '', dealers = [], now = new Date() } = {}) {
    const name = cleanName(input?.name);
    if (!name) return { error: 'Enter the dealer or shop name.' };
    const owner = nameIndex(dealers).get(nameKey(name));
    if (owner && owner.id !== existing?.id) return { error: owner.hidden === true ? `${cleanName(owner.name)} is in Dealers › Hidden dealers. Open it and tap Show again.` : `${cleanName(owner.name)} is already in your dealers.` };
    const raw10 = String(input?.phone ?? '').trim();
    const phone = raw10 ? cleanMobile(raw10) : '';
    if (raw10 && !phone) return { error: mobileHelp(raw10) };
    const gst = String(input?.gst ?? '').toUpperCase().replace(/\s/g, '');
    if (gst && !GST_RE.test(gst)) return { error: 'The GST number has 15 letters and numbers. Check it or leave it empty.' };
    const raw = String(input?.opening ?? '').replace(/[,₹\s]/g, '');
    const op = raw === '' ? 0 : Number(raw);
    if (!Number.isFinite(op) || op < 0) return { error: 'Enter the old balance in rupees.' };
    if (op > 100000000) return { error: 'That old balance looks too big. Check it.' };
    const at = now.toISOString();
    const base = existing ? { ...existing } : { id: dealerId(was || name), createdAt: at };
    // A new name keeps the older ones: every bill saved with them stays in this ledger.
    const names = [...new Map([...arr(existing?.names), existing?.name, was].map(cleanName).filter((n) => n && nameKey(n) !== nameKey(name)).map((n) => [nameKey(n), n])).values()].slice(-20);
    const dealer = { ...base, name, phone, place: String(input?.place ?? '').replace(/\s+/g, ' ').trim().slice(0, 160), gst, updatedAt: at };
    if (names.length) dealer.names = names; else delete dealer.names;
    if (input?.sells) dealer.sells = DEALER_KINDS.map((k) => k.key).filter((k) => input.sells.includes(k));
    if (op > 0) dealer.opening = { amount: Math.round(op), date: ymd(existing?.opening?.date) || todayYmd(now) }; else delete dealer.opening;
    return { dealer };
}

/**
 * How a purchase is paid → what to save. total, paid (₹ paid now).
 * Returns { payLater, part: ₹ of a part payment, full: ₹ of a purchase paid at once } or { error }.
 */
export function splitPay({ total, paid, dealer }) {
    const t = Math.max(0, Math.round(num(total)));
    const raw = String(paid ?? '').replace(/[,₹\s]/g, '');
    const p = raw === '' ? 0 : Number(raw);
    if (!Number.isFinite(p) || p < 0) return { error: 'Enter how much you paid now.' };
    const n = Math.round(p);
    if (n > t) return { error: `Paid now is more than the total (₹${t.toLocaleString('en-IN')}).` };
    if (n === t) return { payLater: false, part: 0, full: t };
    if (!cleanName(dealer)) return { error: 'Choose who you bought from (you pay them later).' };
    return { payLater: true, part: n, full: 0 };
}
