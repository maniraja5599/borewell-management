// Expenses, diesel and cash in hand. Each money entry is a record (kind 'cash', migration 0016):
//
//   type 'expense'   money spent: category (Spares, Food, Bike, Service, ...), paid from cash or UPI / bank
//   type 'diesel'    litres × (rate − disc per litre) = amount (typed by hand: exactly that amount); bunk name (or "from a vehicle"); vehicleId = whose tank
//   type 'in'        cash given to this person (by the owner, the office or someone else)
//   type 'handover'  cash handed to the owner or the office; it leaves the person's cash only after
//                    the receiver ticks "Received ✓"
//   type 'move'      stock moved between two rigs (stock/moveMath.js): − on the rig that gave, + on the rig that got.
//                    Counts in a rig's spending, adds up to 0 for the company, never touches anyone's cash.
//
// Cash put right by the owner (cashAdjust.js, 29 Dec 2026): an 'in' or a received 'handover' with fix = { was, now, why }.
//
// rigId: the rig (null = office). holderId / holderName: whose cash it is (the signed-in person;
// 'me' on a phone that does not use the cloud).
//
// Cash in hand of a person =  cash in + customer payments they took in cash (bill payment.by)
//                           − expenses and diesel paid in cash − hand-overs that were received.
// Pure functions: no DOM, no storage.
import { todayYmd } from '../workers/workersMath.js';
import { dieselFits, sameBill } from '../stock/dieselMath.js';

export const CASH_TYPES = [
    { key: 'expense', label: 'Expense' },
    { key: 'diesel', label: 'Diesel' },
    { key: 'in', label: 'Cash received' },
    { key: 'handover', label: 'Handed over' },
    { key: 'advance', label: 'Advance to a worker' },   // from Attendance (0017)
    { key: 'wage', label: 'Wages paid' }                 // from Attendance (0017)
];
export const PAID_BY = [
    { key: 'cash', label: 'Cash' },
    { key: 'upi', label: 'UPI' },
    { key: 'bank', label: 'Bank' }
];
export const FROM = [
    { key: 'owner', label: 'Owner' },
    { key: 'office', label: 'Office' },
    { key: 'other', label: 'Other' }
];
export const TO = [
    { key: 'owner', label: 'Owner' },
    { key: 'office', label: 'Office' }
];
/** The company's list before the owner changed anything (all names with pictures: expenseArt.js). Diesel has its own form. */
export const DEFAULT_CATEGORIES = Object.freeze([
    { key: 'spares', label: 'Spares' },
    { key: 'food', label: 'Food' },
    { key: 'bike', label: 'Bike' },
    { key: 'service', label: 'Service' },
    { key: 'other', label: 'Other' }
]);
export const LOCAL_HOLDER = { id: 'me', name: 'Me' };

const MAX_AMOUNT = 10000000;
const MAX_NAMES = 80;
const ymdOk = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
const text = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
/** "Bike petrol" → bike_petrol. A name in another script (only letters a–z are kept) gets a key from its letters. */
export const nameKey = (label) => text(label, 40).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || `n${[...text(label, 40)].reduce((h, ch) => (h * 31 + ch.codePointAt(0)) >>> 0, 7).toString(36)}`;
/** A number from a form box ('' / null = null; junk = NaN). */
const numIn = (v) => {
    if (v === '' || v === null || v === undefined) return null;
    const n = Number(String(v).replace(/[,₹\s]/g, ''));
    return Number.isFinite(n) ? n : NaN;
};
const r2 = (n) => Math.round(n * 100) / 100;
export const inr = (n) => { const v = Math.round(Number(n) || 0); return `${v < 0 ? '−' : ''}₹${Math.abs(v).toLocaleString('en-IN')}`; };

// ---------------------------------------------------------------------------- categories

/** The company's categories (cleaned); 'other' is always there. */
export function categories(brand) {
    const list = Array.isArray(brand?.expenseCategories) ? brand.expenseCategories : DEFAULT_CATEGORIES;
    const seen = new Set();
    const out = [];
    for (const c of list) {
        const label = text(c?.label, 40);
        const key = text(c?.key, 40) || nameKey(label);
        if (!label || seen.has(key) || key === 'diesel') continue;
        seen.add(key);
        if (c.off !== true) out.push({ key, label, ...(c.ic ? { ic: text(c.ic, 30) } : {}) });
    }
    if (!seen.has('other')) out.push({ key: 'other', label: 'Other' });
    return out.slice(0, MAX_NAMES);
}

const rawNames = (saved) => (Array.isArray(saved) ? saved : DEFAULT_CATEGORIES).filter((c) => text(c?.label, 40)).map((c) => ({ ...c, key: text(c.key, 40) || nameKey(c.label) }));

/**
 * The company's list after a change of one name: { list } or { error }.
 * name = { key (none = new), label, ic, off }. A known name (Food, Tea …) is only in the list once the owner changed it.
 * others = every name the owner sees, so two never have the same words. Old entries keep the name they were saved with.
 */
export function saveName(saved, name, others = []) {
    const label = text(name?.label, 40);
    if (!label) return { error: 'Type the name.' };
    if (/^diesel$/i.test(label)) return { error: 'Diesel has its own picture.' };
    const same = (a, b) => text(a, 40).toLowerCase() === text(b, 40).toLowerCase();
    if (others.some((c) => c.key !== name.key && !c.off && same(c.label, label))) return { error: `${label} is already there.` };
    const list = rawNames(saved);
    let key = name.key || nameKey(label);
    if (!name.key) while (list.some((c) => c.key === key && !same(c.label, label)) || others.some((c) => c.key === key && !same(c.label, label))) key += '_';
    const next = { key, label, ...(name.ic ? { ic: text(name.ic, 30) } : {}), ...(name.off ? { off: true } : {}) };
    const at = list.findIndex((c) => c.key === key);
    if (at < 0 && list.length >= MAX_NAMES) return { error: `Up to ${MAX_NAMES} names.` };
    return { list: at < 0 ? [...list, next] : list.map((c, i) => (i === at ? next : c)), key };
}

// ---------------------------------------------------------------------------- entries

/** Smaller ones come twice a day (tea, food): not asked about. */
const TWICE_FROM = 500;
/** The entry already there with the same thing, amount, day and rig (owner and manager both typed it), or null. */
export function sameMoney(list, e) {
    const sum = (x) => Number(x.payLater ? x.dueAmount : x.amount) || 0;
    if (!e || sum(e) < TWICE_FROM || !['expense', 'diesel', 'advance'].includes(e.type)) return null;
    return (list || []).find((x) => x && !x.deleted && x.id !== e.id && x.type === e.type && x.date === e.date && sum(x) === sum(e)
        && (x.rigId || null) === (e.rigId || null) && (x.category || '') === (e.category || '') && (x.workerId || '') === (e.workerId || '') && (x.vehicleId || '') === (e.vehicleId || '')) || null;
}
/** Asks once: ask(list, entry) → the entry that is there already, or null = save it. The same Save a moment later goes through. */
export function askTwice(now = Date.now) {
    let sig = ''; let at = 0;
    return (list, e) => {
        const hit = sameMoney(list, e);
        const s = hit ? [e.type, e.category, e.workerId, e.vehicleId, e.amount, e.dueAmount, e.date, e.rigId].join('|') : '';
        if (!hit || (s === sig && now() - at > 700)) { sig = ''; return null; } // 700 ms: not the second half of a double tap
        if (s !== sig) { sig = s; at = now(); }
        return hit;
    };
}
/** "Tools ₹4,500 is there already for today, by Kumar. Tap Save again to add one more." */
export const twiceText = (hit, title, me, today = todayYmd()) => `${title} ${inr(hit.payLater ? hit.dueAmount : hit.amount)} is there already ${hit.date === today ? 'today' : 'for that day'}${hit.holderName && hit.holderId !== me?.id ? `, by ${hit.holderName}` : ''}. Save again only if it was paid twice.`;

/**
 * Check and build an entry from the form. Returns { entry } or { error }.
 * me = { id, name } of the person on this phone (the holder of a new entry).
 */
export function makeEntry(input, { existing = null, me = LOCAL_HOLDER, cats = DEFAULT_CATEGORIES, now = new Date() } = {}) {
    const type = CASH_TYPES.some((t) => t.key === input?.type) ? input.type : 'expense';
    const date = ymdOk(input?.date) ? input.date : todayYmd(now);
    if (date > todayYmd(now)) return { error: 'The date cannot be in the future.' };
    const note = text(input?.note, 200);
    const out = { type, date, note };

    if (type === 'diesel') {
        const litres = numIn(input?.litres);
        if (litres === null || Number.isNaN(litres) || litres <= 0 || litres > 5000) return { error: 'Enter the litres (for example 50).' };
        const source = input?.source === 'vehicle' ? 'vehicle' : 'bunk';
        // Diesel taken from a vehicle cost nothing now (it was paid when that vehicle was filled).
        const rate = source === 'vehicle' ? null : numIn(input?.rate);
        if (Number.isNaN(rate) || (rate !== null && (rate < 0 || rate > 500))) return { error: 'Enter the rate per litre (for example 92.50).' };
        if (source === 'bunk' && !(rate > 0)) return { error: 'Enter the rate per litre (for example 92.50).' };
        // Discount per litre (Dec 2026, owner 3-A): only the net "You pay" goes to Expenses / Money.
        const disc = source === 'vehicle' ? null : numIn(input?.disc);
        if (Number.isNaN(disc) || (disc !== null && (disc < 0 || (rate > 0 && disc >= rate)))) return { error: 'The discount must be less than the rate per litre.' };
        out.litres = r2(litres);
        out.rate = rate ? r2(rate) : null;
        if (rate && disc > 0) out.disc = r2(disc);
        // total = the amount typed by hand: it is saved as typed, never worked out again from rounded litres.
        const total = rate ? numIn(input?.total) : null;
        if (total !== null && !(total > 0 && total <= MAX_AMOUNT)) return { error: 'Enter the amount in rupees.' };
        if (total && !dieselFits(total, out.litres, out.rate - (out.disc || 0))) return { error: `${out.litres} L × ₹${r2(out.rate - (out.disc || 0))} is not ${inr(total)}. Check the litres and the rate.` };
        out.amount = !rate ? 0 : total ? Math.round(total) : sameBill(existing, out.litres, out.rate, out.disc) ?? Math.round(litres * (rate - (out.disc || 0)));
        out.source = source;
        out.bunk = text(input?.bunk, 60);
        // Which vehicle's tank it went into (diesel per vehicle, Dec 2026). None = "Not marked".
        const veh = text(input?.vehicleId, 120);
        if (veh) out.vehicleId = veh;
        // Pay later (23 Dec 2026): the bill waits with the bunk (Dealers). It is spent money on the day the
        // bunk is paid, like pipes and bits bought on credit, so the amount here stays 0.
        if (source === 'bunk' && input?.paidBy === 'later' && out.amount > 0) {
            if (!out.bunk) return { error: 'Choose the bunk (you pay them later).' };
            out.payLater = true;
            out.dueAmount = out.amount;
            out.amount = 0;
        }
        out.paidBy = out.amount > 0 && PAID_BY.some((p) => p.key === input?.paidBy) ? input.paidBy : (out.amount > 0 ? 'cash' : null);
    } else {
        const amount = numIn(input?.amount);
        if ((type === 'advance' || type === 'wage') && !text(input?.workerId, 120)) return { error: 'Choose the worker.' };
        if (amount === null || Number.isNaN(amount) || amount <= 0) return { error: 'Enter the amount in rupees.' };
        if (amount > MAX_AMOUNT) return { error: 'That amount looks too big. Check it.' };
        out.amount = Math.round(amount);
        if (type === 'expense') {
            const cat = cats.find((c) => c.key === input?.category)
                || (existing?.category === input?.category && existing?.categoryLabel ? { key: existing.category, label: existing.categoryLabel } : null);
            if (!cat) return { error: 'Choose what it was for.' };
            out.category = cat.key;
            out.categoryLabel = cat.label;
            // An own name's picture goes along: staff cannot save the company's list, so the others see it from the entry.
            if (cat.own && cat.pic) out.ic = text(cat.pic, 30);
            out.paidBy = PAID_BY.some((p) => p.key === input?.paidBy) ? input.paidBy : 'cash';
        } else if (type === 'advance' || type === 'wage') {
            out.workerId = text(input.workerId, 120);
            out.workerName = text(input?.workerName, 80);
            out.paidBy = PAID_BY.some((p) => p.key === input?.paidBy) ? input.paidBy : 'cash';
        } else if (type === 'in') {
            out.from = FROM.some((f) => f.key === input?.from) ? input.from : 'owner';
            out.fromName = text(input?.fromName, 80);
            if (out.from === 'other' && !out.fromName) return { error: 'Who gave the cash?' };
        } else {
            out.to = TO.some((t) => t.key === input?.to) ? input.to : 'owner';
            out.toName = text(input?.toName, 80);
        }
    }
    if (existing?.receivedAt) return { error: 'Already received. Ask the owner to change it.' };

    const at = now.toISOString();
    const base = existing ? { ...existing } : {
        id: `cash_${now.getTime()}_${Math.random().toString(36).slice(2, 7)}`,
        holderId: me?.id || LOCAL_HOLDER.id,
        holderName: text(me?.name, 80),
        createdAt: at
    };
    // Old fields of another type do not stay behind when the type changes.
    for (const k of ['category', 'categoryLabel', 'ic', 'paidBy', 'litres', 'rate', 'disc', 'vehicleId', 'source', 'bunk', 'payLater', 'dueAmount', 'from', 'fromName', 'to', 'toName', 'workerId', 'workerName']) delete base[k];
    return { entry: { ...base, ...out, rigId: input?.rigId || null, updatedAt: at } };
}

/**
 * Entries saved before this phone knew who is signed in (holder 'me') become the signed-in
 * person's. Returns the changed list, or null when nothing changed.
 */
export function adoptLocalEntries(entries, me, now = new Date()) {
    if (!me?.id || me.id === LOCAL_HOLDER.id) return null;
    let changed = false;
    const next = (entries || []).map((e) => {
        if (!e || e.holderId !== LOCAL_HOLDER.id) return e;
        changed = true;
        return { ...e, holderId: me.id, holderName: text(me.name, 80), updatedAt: now.toISOString() };
    });
    return changed ? next : null;
}

/** The owner / office ticks a hand-over "Received ✓". */
export function markReceived(e, me, now = new Date()) {
    return { ...e, receivedAt: now.toISOString(), receivedById: me?.id || LOCAL_HOLDER.id, receivedByName: text(me?.name, 80), updatedAt: now.toISOString() };
}
export function undoReceived(e, now = new Date()) {
    const { receivedAt, receivedById, receivedByName, ...rest } = e;
    return { ...rest, updatedAt: now.toISOString() };
}

/** What this entry does to its holder's cash (pending hand-overs do nothing yet). */
export function cashEffect(e) {
    const amt = Math.max(0, Number(e?.amount) || 0);
    switch (e?.type) {
        case 'in': return amt;
        case 'expense':
        case 'diesel':
        case 'advance':
        case 'wage': return e.paidBy === 'cash' ? -amt : 0;
        case 'handover': return e.receivedAt ? -amt : 0;
        default: return 0;
    }
}

/**
 * Money taken in hand: a Cash payment, or the advance typed on the bill (new advances carry who took it;
 * one received by UPI / bank can be switched to that mode with ✏️ in Payments).
 */
export function isCashPayment(p) {
    // inHand: a mode the owner added as "cash in hand" (payment modes, 8 Dec 2026).
    return Boolean(p) && (p.mode === 'Cash' || p.inHand === true || (p.mode === 'Advance' && p.isAdvance === true));
}

/** Customer payments taken in cash by this person: [{ billId, billNo, custName, date, amount, rigId }]. */
export function collections(bills, holderId) {
    const out = [];
    for (const b of bills || []) {
        if (!b || !Array.isArray(b.payments)) continue;
        for (const p of b.payments) {
            if (!p || !isCashPayment(p) || p.by?.id !== holderId) continue;
            const amount = Math.round(Number(p.amount) || 0);
            // An advance given back when a booking was cancelled is cash out of the same hand.
            if (amount > 0 || (amount < 0 && p.refund === true)) out.push({ billId: b.id, ...(b.bookingId ? { bookingId: b.bookingId } : {}), billNo: b.billNo || '', custName: b.custName || '', date: String(p.date || '').slice(0, 10), amount, rigId: b.rigId || null, payId: p.id });
        }
    }
    return out;
}

/**
 * One person's cash book: balance and the lines behind it (latest first).
 * lines: { date, kind: 'entry'|'collection', amount (+in / −out / 0 pending), entry?, bill? }
 */
export function cashBook(entries, bills, holderId) {
    const mine = (entries || []).filter((e) => e && !e.deleted && e.holderId === holderId && e.type !== 'move');
    const got = collections(bills, holderId);
    const t = { received: 0, collected: 0, spent: 0, handedOver: 0, fixed: 0, pending: 0, pendingCount: 0 };
    const lines = [];
    for (const e of mine) {
        const fx = cashEffect(e);
        if (e.fix) t.fixed += fx;
        else if (e.type === 'in') t.received += fx;
        else if (e.type === 'handover') {
            if (e.receivedAt) t.handedOver += -fx;
            else { t.pending += Number(e.amount) || 0; t.pendingCount += 1; }
        } else t.spent += -fx;
        lines.push({ date: e.date, at: e.createdAt || '', kind: 'entry', amount: fx, entry: e });
    }
    for (const c of got) {
        t.collected += c.amount;
        lines.push({ date: c.date, at: '', kind: 'collection', amount: c.amount, bill: c });
    }
    lines.sort((a, b) => b.date.localeCompare(a.date) || String(b.at).localeCompare(String(a.at)));
    return { ...t, balance: t.received + t.collected + t.fixed - t.spent - t.handedOver, lines };
}

/** Everyone who holds cash (entries or cash collections), with their balance; biggest first. */
export function holders(entries, bills, me = null) {
    const names = new Map();
    for (const e of entries || []) if (e && !e.deleted && e.holderId && e.type !== 'move') names.set(e.holderId, e.holderName || names.get(e.holderId) || '');
    for (const b of bills || []) for (const p of (Array.isArray(b?.payments) ? b.payments : [])) {
        if (p && isCashPayment(p) && p.by?.id && !names.has(p.by.id)) names.set(p.by.id, p.by.name || '');
    }
    if (me?.id && !names.has(me.id)) names.set(me.id, me.name || '');
    return [...names.entries()].map(([id, name]) => {
        const book = cashBook(entries, bills, id);
        return { id, name: name || 'Someone', balance: book.balance, pending: book.pending, pendingCount: book.pendingCount };
    }).sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name));
}

/** Hand-overs waiting for "Received ✓", oldest first. */
export function pendingHandovers(entries, { to = null } = {}) {
    return (entries || []).filter((e) => e && !e.deleted && e.type === 'handover' && !e.receivedAt && (!to || e.to === to))
        .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Money spent in a period (expenses + diesel, any payment way), for one rig, the office (rigId 'office')
 * or everything (null). moved = the value of stock that came from (+) or went to (−) other rigs, part of total.
 * { total, moved, count, byCategory: [{ key, label, amount, count }], diesel: { litres, amount, rate, count } }
 */
export function spendSummary(entries, { rigId = null, start = '', end = '9999-12-31', holderId = null } = {}) {
    const list = (entries || []).filter((e) => e && !e.deleted && ['expense', 'diesel', 'advance', 'wage'].includes(e.type)
        && e.date >= start && e.date <= end
        && (!holderId || e.holderId === holderId)
        && (rigId === null || (rigId === 'office' ? !e.rigId : e.rigId === rigId)));
    // Seen by rig: for one person (holderId) a move is not something they spent.
    const moved = holderId ? 0 : (entries || []).reduce((t, e) => (e && !e.deleted && e.type === 'move' && e.date >= start && e.date <= end
        && (rigId === null || (rigId === 'office' ? !e.rigId : e.rigId === rigId)) ? t + (Number(e.amount) || 0) : t), 0);
    const cats = new Map();
    const diesel = { litres: 0, amount: 0, rate: null, count: 0, pricedLitres: 0 };
    let total = 0;
    for (const e of list) {
        const amt = Number(e.amount) || 0;
        total += amt;
        if (e.type === 'diesel') {
            diesel.litres += Number(e.litres) || 0;
            diesel.amount += amt;
            diesel.count += 1;
            if (amt > 0) diesel.pricedLitres += Number(e.litres) || 0;
            continue;
        }
        const key = e.type === 'expense' ? e.category : 'wages';
        const c = cats.get(key) || { key, label: e.type === 'expense' ? (e.categoryLabel || e.category) : 'Wages & advances', amount: 0, count: 0 };
        c.amount += amt;
        c.count += 1;
        cats.set(key, c);
    }
    diesel.litres = r2(diesel.litres);
    diesel.rate = diesel.pricedLitres ? r2(diesel.amount / diesel.pricedLitres) : null;
    delete diesel.pricedLitres;
    const byCategory = [...cats.values()].sort((a, b) => b.amount - a.amount);
    if (diesel.count) byCategory.unshift({ key: 'diesel', label: 'Diesel', amount: diesel.amount, count: diesel.count });
    byCategory.sort((a, b) => b.amount - a.amount);
    return { total: total + moved, moved, count: list.length, byCategory, diesel };
}

/**
 * One day's spending in three parts (Expenses "Spent today", owner 20 Dec 2026):
 * { total, diesel, staff (advances + wages), other, moved (stock from / to other rigs), count }.
 */
export function daySpend(entries, { day, rigId = null, holderId = null } = {}) {
    const s = spendSummary(entries, { rigId, start: day, end: day, holderId });
    const staff = s.byCategory.find((c) => c.key === 'wages')?.amount || 0;
    return { total: s.total, diesel: s.diesel.amount, staff, other: s.total - s.moved - s.diesel.amount - staff, moved: s.moved, count: s.count };
}

/**
 * One person's cash for one day, like a cash register (Day book, owner 20 Dec 2026):
 * start (cash left from the days before) + got − spent + fixed (put right by the owner) = end (cash tonight).
 * lines = that day's lines, oldest first; a line paid by UPI / bank has amount 0 (not cash).
 */
export function dayBook(entries, bills, holderId, day) {
    const book = cashBook(entries, bills, holderId);
    let start = 0;
    let got = 0;
    let spent = 0;
    let fixed = 0;
    const lines = [];
    for (const l of book.lines) {
        if (l.date < day) start += l.amount;
        else if (l.date === day) {
            if (l.entry?.fix) fixed += l.amount;
            else if (l.amount > 0) got += l.amount; else spent += -l.amount;
            lines.push(l);
        }
    }
    lines.reverse();
    return { start, got, spent, fixed, end: start + got - spent + fixed, lines };
}

/**
 * One person's cash for a month, for the card on a manager's Home (28 Dec 2026):
 * before (left from the months before) + customers + given + fixed (put right by the owner) − spent − back = balance (with them now).
 */
export function cashMonth(entries, bills, holderId, month) {
    const book = cashBook(entries, bills, holderId);
    const t = { before: 0, customers: 0, given: 0, fixed: 0, spent: 0, back: 0, fromOwner: true };
    for (const l of book.lines) {
        if (l.date < `${month}-01`) t.before += l.amount;
        else if (l.kind === 'collection') t.customers += l.amount;
        else if (l.entry.fix) t.fixed += l.amount;
        else if (l.entry.type === 'in') { t.given += l.amount; if (l.entry.from !== 'owner') t.fromOwner = false; } else if (l.entry.type === 'handover') t.back -= l.amount;
        else t.spent -= l.amount;
    }
    return { ...t, balance: book.balance, pending: book.pending, pendingCount: book.pendingCount, lines: book.lines.length };
}

/** Bunk names typed before, most used first (type 1–2 letters to pick an old one). */
export function bunkNames(entries) {
    const n = new Map();
    for (const e of entries || []) {
        const b = text(e?.bunk, 60);
        if (!b || e.type !== 'diesel' || e.source === 'vehicle') continue; // a vehicle's name is not a bunk
        const k = b.toLowerCase();
        const cur = n.get(k) || { name: b, count: 0 };
        cur.count += 1;
        n.set(k, cur);
    }
    return [...n.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).map((x) => x.name);
}

/** One line for an entry, e.g. "Diesel · 50 L × ₹92.50 · IOC Mohanur". */
export function entryTitle(e) {
    if (e?.fix) return `Cash adjusted · ${e.fix.why || 'counted'}`;
    switch (e?.type) {
        case 'diesel': return `Diesel · ${Number(e.litres || 0).toLocaleString('en-IN')} L`;
        case 'in': return `Cash received from ${e.from === 'other' ? (e.fromName || 'someone') : e.from === 'office' ? (e.fromName ? `office (${e.fromName})` : 'office') : 'owner'}`;
        case 'handover': return `Handed to ${e.to === 'office' ? 'office' : 'owner'}${e.toName ? ` (${e.toName})` : ''}`;
        case 'advance': return `Advance to ${e.workerName || 'a worker'}`;
        case 'wage': return `Wages paid to ${e.workerName || 'a worker'}`;
        default: return e?.categoryLabel || 'Expense';
    }
}
export function entryLine(e) {
    if (e?.fix) return [`${inr(e.fix.was)} → ${inr(e.fix.now)}`, e.note && e.note !== e.fix.why ? e.note.replace(`${e.fix.why}: `, '') : '', e.by?.name ? `by ${e.by.name}` : ''].filter(Boolean).join(' · ');
    const parts = [];
    if (e.type === 'diesel') {
        const r2s = (n) => Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        if (e.rate) parts.push(`₹${r2s(e.rate)}/L${e.disc ? ` − ₹${r2s(e.disc)} off` : ''}`);
        parts.push(e.source === 'vehicle' ? `from a vehicle${e.bunk ? ` (${e.bunk})` : ''}` : (e.bunk || 'bunk'));
        if (e.payLater) parts.push(`pay later ${inr(e.dueAmount)}`);
    }
    if (['expense', 'diesel', 'advance', 'wage'].includes(e.type) && e.paidBy && e.paidBy !== 'cash') parts.push(`paid by ${e.paidBy === 'upi' ? 'UPI' : 'bank'}`);
    if (e.type === 'handover') parts.push(e.receivedAt ? `received${e.receivedByName ? ` by ${e.receivedByName}` : ''} ✓` : 'waiting for Received ✓');
    if (e.note) parts.push(e.note);
    return parts.join(' · ');
}
