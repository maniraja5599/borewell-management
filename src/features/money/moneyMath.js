// 1f Money view (owner, 13 Dec 2026): profit of a month, for all rigs or one rig.
// Pure: bills and cash entries in, numbers out. Nothing new is typed — every rupee spent is already
// a cash entry (expenses, diesel, wages, advances; EMI, papers and service "Paid" add one too).
//   Billed     = final bills (not quotations) dated in the month
//   Got        = payments received in the month (on any bill)
//   To collect = what is still due on the month's bills
//   Spent      = expense + diesel + wage + advance entries dated in the month
//                (one rig: also the value of stock moved from / to other rigs; for all rigs that is 0)
//   Refunds    = money back from a dealer for a bit (Bits › At dealer › Refund, owner 19 Dec 2026)
//   GST        = GST on the month's bills: it goes to the government, so it is not profit (owner 23 Dec 2026)
//   Profit     = Billed − GST − Spent + Refunds
// Rigs: a bill without rigId belongs to the default rig; a cash entry without rigId is "office"
// money, counted only under All rigs.
import { boreCount } from '../../core/bores.js';
import { isHired } from '../../core/hired.js';
import { isUpkeep } from '../cash/expenseArt.js';
import { isInvoice, billDay, totalOf, dueOf, customerOf } from '../report/reportMath.js';

export const SPEND_GROUPS = Object.freeze([
    { key: 'diesel', label: 'Diesel', ic: '⛽' },
    { key: 'hire', label: 'Rigs I hire', ic: '🤝' },
    { key: 'wages', label: 'Wages & advances', ic: '👷' },
    { key: 'emi', label: 'Loan EMI', ic: '🏦' },
    { key: 'service', label: 'Service & spares', ic: '🔧' },
    { key: 'papers', label: 'Papers (FC, insurance)', ic: '📄' },
    { key: 'other', label: 'Food & other', ic: '🧾' }
]);
const SPEND_TYPES = ['expense', 'diesel', 'wage', 'advance'];

const pad = (n) => String(n).padStart(2, '0');
export const monthOf = (day) => String(day || '').slice(0, 7);
export const thisMonth = (now = new Date()) => `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
export function addMonths(month, n) {
    const [y, m] = month.split('-').map(Number);
    const d = new Date(y, m - 1 + n, 1);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const monthShort = (month) => MONTHS[Number(month.slice(5, 7)) - 1] || month;
export const monthLong = (month) => `${monthShort(month)} ${month.slice(0, 4)}`;

/** Which spend group a cash entry goes in, or null when it is not money spent. */
export function groupOf(e) {
    if (!e || e.deleted || !SPEND_TYPES.includes(e.type) || !(Number(e.amount) > 0)) return null;
    if (e.type === 'diesel') return 'diesel';
    if (e.type === 'wage' || e.type === 'advance') return 'wages';
    const c = String(e.category || '');
    if (c === 'diesel_bunk') return 'diesel'; // diesel taken on credit, paid now
    if (c === 'loan_emi') return 'emi';
    if (c === 'rig_hire') return 'hire'; // paid to a rig we hire
    if (c === 'vehicle_papers') return 'papers';
    if (isUpkeep(c)) return 'service'; // rig, compressor and vehicle upkeep: spares, oil, welding, puncture …
    return 'other';
}

const billRig = (b, defaultRig) => b.rigId || defaultRig || null;
/** rig: null = all rigs. A bore drilled by a hired rig, and its hire, are never the money of one of our own rigs. */
const billIn = (b, rig, defaultRig) => !b?.deleted && isInvoice(b) && (rig === null || (!isHired(b) && billRig(b, defaultRig) === rig));
const cashIn = (e, rig) => rig === null || ((e.rigId || null) === rig && e.category !== 'rig_hire');

/**
 * Payments received on the days `on(day)` accepts, on the bills of this rig (date of the payment; old bills: bill day).
 * The commission an agent kept settles the bill, but no money came to us: not in here (server: drillrig.company_today).
 * `pre` in the sums below = advances of bookings that have no bill yet (bookings/bookingMath.js openMoney): money got, nothing else.
 */
export function gotIn(bills, on, rig = null, defaultRig = null) {
    let got = 0;
    for (const b of bills) {
        if (!billIn(b, rig, defaultRig)) continue;
        if (Array.isArray(b.payments)) {
            for (const p of b.payments) {
                if (p?.agentCommission) continue;
                const day = String(p?.date || '').slice(0, 10) || billDay(b);
                if (on(day)) got += Number(p?.amount) || 0;
            }
        } else if (on(billDay(b))) got += Number(b?.snapshot?.advancePaidAmount) || 0;
    }
    return Math.round(got);
}

/** Money of this bill the party gave straight to a hired rig, on the days `on(day)` accepts. */
export const toRigIn = (b, on) => (Array.isArray(b?.payments) ? b.payments : []).reduce((t, p) => t + (p?.mode === 'Paid to rig' && on(String(p.date || '').slice(0, 10) || billDay(b)) ? Math.round(Number(p.amount) || 0) : 0), 0);

/** GST on a bill (0 when it is not a GST bill). */
const gstOf = (b) => (b?.snapshot?.gstEnabled ? Math.round(Number(b.snapshot.gstAmount) || 0) : 0);
/** "Billed ₹1,18,000 − GST ₹18,000 − Spent ₹40,000": how the profit is made (Money, Home › Spent). */
export const profitSum = (x) => `Billed ${inr(x.billed)}${x.gst ? ` − GST ${inr(x.gst)}` : ''} − Spent ${inr(x.spent)}${x.refunds ? ` + Refunds ${inr(x.refunds)}` : ''}`;

/** The month for all rigs (rig null) or one rig. */
/** on(day): another time than a month (Ask DrillRig: "last 3 months"). */
export function moneyFor({ bills = [], pre = [], cash = [], tools = [], month, rig = null, defaultRig = null, on = (day) => monthOf(day) === month }) {
    const mine = bills.filter((b) => billIn(b, rig, defaultRig) && on(billDay(b)));
    const billed = mine.reduce((t, b) => t + totalOf(b), 0);
    const gst = mine.reduce((t, b) => t + gstOf(b), 0);
    const dues = mine.filter((b) => dueOf(b) > 0);
    const groups = Object.fromEntries(SPEND_GROUPS.map((g) => [g.key, 0]));
    for (const e of cash) {
        const g = groupOf(e);
        if (g && cashIn(e, rig) && on(e.date)) groups[g] += Math.round(Number(e.amount));
    }
    // The party paid the hired rig straight: it is in Got, and it left again to the rig.
    for (const b of bills) if (billIn(b, rig, defaultRig)) groups.hire += toRigIn(b, on);
    // Stock moved between rigs: + on the rig that got it, − on the rig that gave it.
    const moved = Math.round(cash.reduce((t, e) => (e && !e.deleted && e.type === 'move' && cashIn(e, rig) && on(e.date) ? t + (Number(e.amount) || 0) : t), 0));
    const spent = Object.values(groups).reduce((t, n) => t + n, 0) + moved;
    // Dealer refunds for bits dated in the month (on the bit's record; its price stays the same).
    // fromDue: no money came back, it was taken off what we owe (we pay the dealer less later).
    let refunds = 0;
    for (const t of tools) {
        if (!t || t.deleted || (rig !== null && t.rigId !== rig)) continue;
        for (const r of t.dealerLog || []) if (r && r.result === 'refund' && r.fromDue !== true && on(r.resultOn)) refunds += Math.round(Number(r.amount) || 0);
    }
    return {
        month, rig, billed, bores: mine.reduce((t, b) => t + boreCount(b.snapshot), 0),
        got: gotIn(pre.length ? [...bills, ...pre] : bills, on, rig, defaultRig),
        toCollect: dues.reduce((t, b) => t + dueOf(b), 0), dueCount: new Set(dues.map(customerOf(dues))).size,
        gst, spent, refunds, profit: billed - gst - spent + refunds,
        groups: [...SPEND_GROUPS.map((g) => ({ ...g, amount: groups[g.key] })).filter((g) => g.amount > 0), ...(moved ? [{ key: 'moved', label: moved > 0 ? 'Stock from other rigs' : 'Stock to other rigs', ic: '🚛', amount: moved }] : [])].sort((a, b) => b.amount - a.amount)
    };
}

/** Profit of the last n months ending with `month` (oldest first). */
export function profitTrend({ bills = [], cash = [], tools = [], month, rig = null, defaultRig = null, n = 6 }) {
    const out = [];
    for (let i = n - 1; i >= 0; i--) {
        const m = addMonths(month, -i);
        const x = moneyFor({ bills, cash, tools, month: m, rig, defaultRig });
        out.push({ month: m, profit: x.profit, billed: x.billed, spent: x.spent });
    }
    return out;
}

/** A short line for the Menu tile / Bills card. */
export function moneyLine(x) {
    if (!x.billed && !x.spent) return 'No bills or expenses yet this month';
    return [`profit ${inr(x.profit)}`, x.toCollect ? `${inr(x.toCollect)} to collect` : ''].filter(Boolean).join(' · ');
}
export const inr = (n) => { const v = Math.round(Number(n) || 0); return `${v < 0 ? '−' : ''}₹${Math.abs(v).toLocaleString('en-IN')}`; };
