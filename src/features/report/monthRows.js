// Full report, month by month (owner, 29 Dec 2026: "neraiya entry vantha epdi kaatanum"): one line for each month, or for
// each day when the dates are in one month. Pure. The same rules as the Money page (moneyMath.js moneyFor), but only the
// chosen days, and every bill and entry is read once: 50,000 bills and 3 years stay quick.
//   billed = final bills of these days · got = money that came in these days, on any bill · spent = expenses, diesel, wages,
//   advances and what a party paid a hired rig straight · left = got − spent
import { boreCount, newFeet } from '../../core/bores.js';
import { isHired } from '../../core/hired.js';
import { groupOf, monthLong } from '../money/moneyMath.js';
import { billDay, dueOf, isInvoice, parseYmd, paymentsOf, totalOf } from './reportMath.js';

const num = (v) => Number(v) || 0;
const dayOf = (e) => String(e?.date || '').slice(0, 10);
export const oneMonth = (r) => r.start.slice(0, 7) === r.end.slice(0, 7);
export const dayLabel = (day) => parseYmd(day).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

/**
 * { by: 'day' | 'month', rows: [{ key, label, start, end, bills, bores, feet, billed, got, spent, left, due }], total }
 * newest first; a day or month with nothing is not there. r = { start, end }. rig null = all.
 */
export function periodRows({ bills = [], pre = [], cash = [], rig = null, defaultRig = null }, r) {
    const by = oneMonth(r) ? 'day' : 'month';
    const map = new Map();
    const at = (day) => {
        const key = by === 'day' ? day : day.slice(0, 7);
        if (!map.has(key)) map.set(key, { key, bills: 0, bores: 0, feet: 0, billed: 0, got: 0, spent: 0, due: 0 });
        return map.get(key);
    };
    const inside = (day) => !!day && day >= r.start && day <= r.end;
    const mine = (b) => rig === null || (!isHired(b) && (b.rigId || defaultRig || null) === rig);
    for (const b of [...bills, ...pre]) {
        if (!b || b.deleted || !(b.advanceOnly || isInvoice(b)) || !mine(b)) continue;
        const day = billDay(b);
        if (!b.advanceOnly && inside(day)) {
            const x = at(day);
            x.bills += 1; x.bores += boreCount(b.snapshot); x.feet += newFeet(b.snapshot); x.billed += totalOf(b); x.due += dueOf(b);
        }
        for (const p of paymentsOf(b)) if (inside(p.date)) at(p.date).got += p.amount;
        for (const p of Array.isArray(b.payments) ? b.payments : []) if (p?.mode === 'Paid to rig') { const d = dayOf(p) || day; if (inside(d)) at(d).spent += Math.round(num(p.amount)); }
    }
    for (const e of cash) {
        if (!e || e.deleted || !inside(dayOf(e)) || !(rig === null || ((e.rigId || null) === rig && e.category !== 'rig_hire'))) continue;
        if (groupOf(e) || e.type === 'move') at(dayOf(e)).spent += Math.round(num(e.amount));
    }
    const lastDay = (m) => { const [y, mm] = m.split('-').map(Number); return `${m}-${String(new Date(y, mm, 0).getDate()).padStart(2, '0')}`; };
    const rows = [...map.values()].map((x) => {
        const got = Math.round(x.got); const due = Math.round(x.due); const feet = Math.round(x.feet);
        const start = by === 'day' ? x.key : `${x.key}-01`;
        const end = by === 'day' ? x.key : lastDay(x.key);
        return { ...x, got, due, feet, left: got - x.spent, label: by === 'day' ? dayLabel(x.key) : monthLong(x.key), start: start < r.start ? r.start : start, end: end > r.end ? r.end : end };
    }).filter((x) => x.bills || x.got || x.spent).sort((a, b) => b.key.localeCompare(a.key));
    const total = rows.reduce((t, x) => { for (const k of ['bills', 'bores', 'feet', 'billed', 'got', 'spent', 'left', 'due']) t[k] += x[k]; return t; }, { bills: 0, bores: 0, feet: 0, billed: 0, got: 0, spent: 0, left: 0, due: 0 });
    return { by, rows, total };
}

/** Months that have a bill, a payment or an expense, newest first; this month is always there. */
export function monthsWith({ bills = [], cash = [] }, today) {
    const s = new Set([today.slice(0, 7)]);
    for (const b of bills) { if (!b || b.deleted) continue; const d = billDay(b); if (d) s.add(d.slice(0, 7)); for (const p of paymentsOf(b)) if (p.date) s.add(p.date.slice(0, 7)); }
    for (const e of cash) if (e && !e.deleted && /^\d{4}-\d{2}/.test(dayOf(e))) s.add(dayOf(e).slice(0, 7));
    return [...s].filter((m) => m <= today.slice(0, 7)).sort().reverse();
}

const small = (s) => String(s || '').toLowerCase();
const STATE = { due: (b) => dueOf(b) > 0, paid: (b) => !(dueOf(b) > 0) };
/** Bills that fit the search (name, bill no, place, mobile) and "Not paid" / "Paid". */
export function findBills(bills, { text = '', state = 'all' } = {}) {
    const q = small(text).trim();
    const tel = q.replace(/\D/g, '');
    return bills.filter((b) => (!STATE[state] || STATE[state](b)) && (!q || [b.custName, b.billNo, b.custLocation, b.custDistrict].some((v) => small(v).includes(q)) || (tel.length >= 4 && String(b.custPhone || '').replace(/\D/g, '').includes(tel))));
}
/** Sorted bills in groups: by day inside one month, by month for longer dates. */
export function groupBills(bills, r) {
    const day = oneMonth(r);
    const out = new Map();
    for (const b of bills) {
        const d = billDay(b); const key = day ? d : d.slice(0, 7);
        if (!out.has(key)) out.set(key, { key, label: day ? dayLabel(d) : monthLong(key), bills: [], billed: 0, due: 0 });
        const g = out.get(key); g.bills.push(b); g.billed += totalOf(b); g.due += dueOf(b);
    }
    return [...out.values()];
}
