// Home (Dashboard) numbers (owner 19 Dec 2026, canvas "Dashboard options": D in the B look).
// Pure: bills and cash in, figures out. The Home page and its "See" pages read these.
import { boreCount, newFeet } from '../../core/bores.js';
import { isHired } from '../../core/hired.js';
import { isInvoice, billDay, totalOf, dueOf, customerOf } from '../report/reportMath.js';
import { addMonths, gotIn, groupOf, monthOf, toRigIn } from '../money/moneyMath.js';

const DAY = 86400000;
const live = (b) => b && !b.deleted && !b.isSample && !b.sample;

/** Home shows only after the first bill is saved (owner: first bill → Dashboard). */
export function hasFirstBill(bills) {
    return (bills || []).some(live);
}

/** Whole days from a 'YYYY-MM-DD' day to today (0 when unknown or in the future). */
export function daysSince(day, today) {
    const a = Date.parse(`${String(day || '').slice(0, 10)}T00:00:00Z`);
    const b = Date.parse(`${String(today).slice(0, 10)}T00:00:00Z`);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
    return Math.max(0, Math.round((b - a) / DAY));
}

/**
 * Who owes money, on every final bill (not only this month): one row per customer, oldest
 * due first, plus how old the money is: 0–30 days, 31–90 days, over 90 days.
 */
export function duesSummary(bills, today) {
    const by = new Map();
    const who = customerOf(bills);
    const buckets = { fresh: 0, mid: 0, old: 0 };
    for (const b of bills || []) {
        if (!live(b) || !isInvoice(b)) continue;
        const due = dueOf(b);
        if (due <= 0) continue;
        const day = billDay(b);
        const days = daysSince(day, today);
        if (days > 90) buckets.old += due; else if (days > 30) buckets.mid += due; else buckets.fresh += due;
        const name = String(b.custName || '').trim() || 'No name';
        const phone = String(b.custPhone || '').trim();
        const key = who(b);
        const row = by.get(key) || { name, phone, place: String(b.custLocation || '').trim(), custId: b.customerId || null, due: 0, bills: 0, days: 0, billIds: [] };
        row.due += due; row.bills += 1; row.days = Math.max(row.days, days); row.billIds.push(b.id);
        if (!row.phone && phone) row.phone = phone;
        if (!row.custId && b.customerId) row.custId = b.customerId;
        by.set(key, row);
    }
    const customers = [...by.values()].sort((a, b) => b.days - a.days || b.due - a.due);
    const total = customers.reduce((t, c) => t + c.due, 0);
    return { total, customers, count: customers.length, over90: customers.filter((c) => c.days > 90).length, buckets };
}

/** Work in a month: bores (final bills), feet drilled (a re-bore: only the new feet), ₹ per ft, diesel ₹ per ft. */
export function workFor({ bills = [], cash = [], month }) {
    const mine = (bills || []).filter((b) => live(b) && isInvoice(b) && monthOf(billDay(b)) === month);
    const feet = Math.round(mine.reduce((t, b) => t + newFeet(b?.snapshot), 0));
    const depth = mine.reduce((t, b) => t + (Number(b?.snapshot?.totalDepth) || 0), 0); // how deep the bores are, old part too
    const billed = mine.reduce((t, b) => t + totalOf(b), 0);
    let diesel = 0;
    const own = Math.round(mine.reduce((t, b) => t + (isHired(b) ? 0 : newFeet(b?.snapshot)), 0)); // our diesel drilled only these
    for (const e of cash || []) if (groupOf(e) === 'diesel' && monthOf(e.date) === month) diesel += Math.round(Number(e.amount) || 0);
    const bores = mine.reduce((t, b) => t + boreCount(b.snapshot), 0); // one bill can hold several bores
    return {
        bores, feet, billed, diesel,
        avgDepth: bores ? Math.round(depth / bores) : 0,
        perFt: feet ? Math.round(billed / feet) : 0,
        dieselPerFt: own && diesel ? Math.round(diesel / own) : 0
    };
}

/** Today: bores and feet of final bills dated today, money got and spent today (SQL 0054 company_today counts the same).
 *  split = where the spent money went: diesel, staff (wages and advances given today), other (22 Dec 2026). */
export function todayFor({ bills = [], pre = [], cash = [], day }) {
    const mine = (bills || []).filter((b) => live(b) && isInvoice(b));
    const now = mine.filter((b) => String(billDay(b)).slice(0, 10) === day);
    const split = { diesel: 0, staff: 0, other: 0 };
    for (const e of cash || []) {
        const g = groupOf(e);
        if (g && String(e.date).slice(0, 10) === day) split[g === 'diesel' ? 'diesel' : g === 'wages' ? 'staff' : 'other'] += Math.round(Number(e.amount));
    }
    for (const b of mine) split.other += toRigIn(b, (d) => String(d).slice(0, 10) === day); // the party paid a hired rig straight
    return {
        bores: now.reduce((t, b) => t + boreCount(b.snapshot), 0),
        feet: Math.round(now.reduce((t, b) => t + newFeet(b?.snapshot), 0)),
        got: gotIn(pre.length ? [...mine, ...pre] : mine, (d) => String(d).slice(0, 10) === day),
        spent: split.diesel + split.staff + split.other,
        split
    };
}

/** The months of the chart, oldest first: n months ending now, or ending at the chosen month when it is older. */
export function chartMonths(month, now, n = 6) {
    const end = month > addMonths(now, -n) ? now : month;
    return Array.from({ length: n }, (_, i) => addMonths(end, i - n + 1));
}

/** Average depth by place, from own final bills: the places with most bores first. */
export function depthByPlace(bills, max = 5) {
    const by = new Map();
    for (const b of bills || []) {
        const ft = Number(b?.snapshot?.totalDepth) || 0;
        const place = String(b?.custLocation || '').replace(/\s+/g, ' ').trim();
        if (!live(b) || !isInvoice(b) || ft <= 0 || !place) continue;
        const k = place.toLowerCase();
        const x = by.get(k) || { place, n: 0, sum: 0 };
        x.n += boreCount(b.snapshot); x.sum += ft;
        by.set(k, x);
    }
    return [...by.values()].map((x) => ({ place: x.place, n: x.n, avg: Math.round(x.sum / x.n) })).sort((a, b) => b.n - a.n || b.avg - a.avg).slice(0, max);
}

/** "₹4.85L", "₹72K", "₹950": short money for the three boxes. */
export function shortInr(n) {
    const v = Math.round(Number(n) || 0);
    const s = v < 0 ? '−' : '';
    const a = Math.abs(v);
    if (a >= 10000000) return `${s}₹${(a / 10000000).toFixed(a >= 100000000 ? 1 : 2).replace(/\.?0+$/, '')}Cr`;
    if (a >= 100000) return `${s}₹${(a / 100000).toFixed(2).replace(/\.?0+$/, '')}L`;
    if (a >= 1000) return `${s}₹${(a / 1000).toFixed(a >= 10000 ? 0 : 1).replace(/\.0$/, '')}K`;
    return `${s}₹${a}`;
}

/** Balance of a month = money got − money spent (owner 19 Dec 2026, "B"). */
export const balanceOf = (m) => Math.round((Number(m?.got) || 0) - (Number(m?.spent) || 0));

/** 0–100 for a bar; null when the whole is unknown. */
export function pctOf(part, whole) {
    const w = Number(whole) || 0;
    if (w <= 0) return null;
    return Math.max(0, Math.min(100, Math.round(((Number(part) || 0) / w) * 100)));
}

/** Bit life left as a bar: new size (165) = 100%, warning size (160) = 0%. */
export function bitPct(mm, newMm = 165, warnMm = 160) {
    if (mm === null || mm === undefined || !Number.isFinite(Number(mm))) return null;
    const span = Number(newMm) - Number(warnMm);
    if (span <= 0) return Number(mm) > Number(warnMm) ? 100 : 0;
    return Math.max(0, Math.min(100, Math.round(((Number(mm) - Number(warnMm)) / span) * 100)));
}

/** Colour of a "left" bar: red at/under 20%, amber under 40%, else green. */
export const barTone = (leftPct) => (leftPct === null ? '' : leftPct <= 20 ? 'is-red' : leftPct < 40 ? 'is-amber' : 'is-green');
