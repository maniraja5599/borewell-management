// 2 Charging, option A (owner, 13 Dec 2026): what an owner pays for some rigs and months.
// One last date for all rigs (owner, 28 Dec 2026, SQL 0078): a further rig changes the amount, never the date.
// Pure. The prices, "early user", saved coupons and My balance come from the server (rewardsStore.js); no
// price = the fee is not switched on: nothing can be paid. The server works out the same sum itself (drillrig.pay_sum) and only
// its answer counts; tests/sqlReferRupees.test.js keeps the two equal.
import { PLANS, EARLY_ACCESS } from '../../config/plans.js';

const inr = (n) => `₹${n.toLocaleString('en-IN')}`;
const s = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** Rupees one saved coupon takes off `amount`. */
const couponOff = (o, amount) => Math.min(amount, Math.round(o.kind === 'percent' ? (amount * o.value) / 100 : Number(o.value)));

/** "1 year", "6 months", "1 month". */
export const periodText = (months) => (months === 12 ? '1 year' : s(months, 'month'));

/** Rupees for one rig on this place (1 = the first rig, the last price is for every rig after it) for so many months. */
export function stepPrice(prices, step, months) {
    const of = (list) => list[Math.min(step, list.length) - 1];
    return months === 12 ? of(prices.year) : Math.round((of(prices.month) * months * (100 - (PLANS.periods.find((x) => x.months === months)?.offPct || 0))) / 100);
}

const DAY = 864e5;
const HALF_DAY = DAY / 2;
const ms = (t) => (typeof t === 'number' ? t : Date.parse(t || '') || 0);
/** When a rig ends (free, coupon or paid days), as the server keeps it. */
export const rigEnd = (r) => Math.max(ms(r?.trial_ends_at), ms(r?.paid_until));
/** It has days of its own after the free time: a payment, a coupon. */
const hasPlan = (r, now) => ms(r?.paid_until) > Math.max(now, ms(r?.trial_ends_at));

/** So many calendar months later (UTC, the last day of a short month), like make_interval(months) on the server. */
export function addMonths(t, n) {
    const d = new Date(t); const day = d.getUTCDate();
    d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n);
    d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
    return d.getTime();
}
/** Whole days from a to b, a started day counts; less than half a day is nothing. */
const daysBetween = (a, b) => (b - a < HALF_DAY ? 0 : Math.ceil((b - a) / DAY));

/**
 * One last date for all rigs (owner, 28 Dec 2026). rigs = getAccess().rigs, hidden ones too. Pure.
 * { till: the date (ms; 0 = nobody has more than the free time), on: rigs in use that run till then, short: rigs in use that end before it,
 *   idle: hidden rigs whose paid time waits for them or for a new lorry }
 */
export function oneDate(rigs = [], now = Date.now()) {
    const use = rigs.filter((r) => r && !r.archived);
    const till = Math.max(0, ...use.filter((r) => hasPlan(r, now)).map(rigEnd));
    const on = use.filter((r) => till && till - rigEnd(r) < HALF_DAY);
    return { till, on, short: till ? use.filter((r) => !on.includes(r)) : [], idle: rigs.filter((r) => r?.archived && hasPlan(r, now)) };
}

/** Days of one year price, of a 6 months price, of a month price. */
const PER = { 12: 365, 6: 182, 1: 30 };

/**
 * What the ticked rigs pay: { ok, rigs: [{ id, step, amount, days, gap, off, pay }], count, months, till, full (at the price of a month), ahead (saved), sum, founding,
 * after (before coupon and balance), coupon, balance, left, total } or { ok: false, reason: 'price' | 'rigs' | 'months' | 'none' }.
 * months 12, 6 or 1: every ticked rig then ends on the same day, so many months after the last date; a rig that ends before it pays its missing days too (days, gap).
 * months 0: only the missing days till the last date (a rig that was just added). Not less than a month's price when the plan is a yearly one.
 * rigs: every rig in use, oldest first: [{ id, picked, trial_ends_at, paid_until }], hidden = rigs that are hidden. The price goes by the count: the first ticked rig, the second …
 * plan: { early: half price in the first year, half_until (null = nothing paid yet), period: months of the last payment }.
 * offers: [{ code, kind: 'percent' | 'flat', value }], oldest first. One coupon for one payment: the one that takes off the most.
 */
export function payQuote({ rigs = [], hidden = [], months, prices = null, plan = {}, offers = [], balance = 0, now = Date.now() }) {
    if (!prices) return { ok: false, reason: 'price' };
    const mine = rigs.filter((r) => r.picked);
    if (!mine.length) return { ok: false, reason: 'rigs' };
    if (months !== 0 && !PLANS.periods.some((x) => x.months === months)) return { ok: false, reason: 'months' };
    const last = oneDate(rigs, now).till;
    if (!months && !last) return { ok: false, reason: 'none' };
    const base = months ? Math.max(now, last, ...mine.map(rigEnd)) : last;
    const from = (r) => Math.max(now, rigEnd(r));
    const list = months ? mine : mine.filter((r) => daysBetween(from(r), base));
    if (!list.length) return { ok: false, reason: 'none' };
    const before = [...rigs, ...hidden.filter((r) => hasPlan(r, now))].filter((r) => base - rigEnd(r) < HALF_DAY).length; // for the missing days they come first
    const period = months || plan.period || 12;
    const until = !plan.early ? 0 : ms(plan.half_until) || addMonths(months ? base : Math.min(...list.map(from)), 12);
    const halfMonths = Array.from({ length: months }, (_, i) => i + 1).filter((k) => addMonths(base, k) <= until + 3 * DAY).length;
    let gaps = 0;
    const lines = list.map((r, i) => {
        const step = (months ? 0 : before) + i + 1; const start = from(r); const days = daysBetween(start, base);
        const amount = months ? stepPrice(prices, step, months) : 0;
        let gap = 0;
        if (days) {
            const place = before + ++gaps;
            gap = Math.round((stepPrice(prices, place, period) * days) / PER[period]);
            if (!months && period > 1) gap = Math.max(gap, stepPrice(prices, place, 1));
            gap = Math.min(gap, ...[1, 6, 12].filter((m) => base - addMonths(start, m) < HALF_DAY).map((m) => stepPrice(prices, place, m))); // never more than a period that is as long
        }
        const halfDays = until >= base ? days : Math.min(days, Math.max(0, Math.ceil((until - start) / DAY)));
        const off = (months ? Math.round((amount * halfMonths * EARLY_ACCESS.foundingDiscountPct) / (100 * months)) : 0) + (days ? Math.round((gap * halfDays * EARLY_ACCESS.foundingDiscountPct) / (100 * days)) : 0);
        return { id: r.id, step, amount, days, gap, off, pay: amount + gap - off, whole: halfMonths === months && halfDays === days };
    });
    const add = (f) => lines.reduce((n, x) => n + f(x), 0);
    const sum = add((x) => x.amount + x.gap); const full = add((x) => stepPrice(prices, x.step, 1) * months + x.gap);
    const found = add((x) => x.off); const after = sum - found;
    const best = offers.map((o) => ({ ...o, off: couponOff(o, after) })).reduce((a, b) => (b.off > (a?.off || 0) ? b : a), null);
    const use = Math.min(Math.max(balance, 0), after - (best?.off || 0));
    return { ok: true, rigs: lines, count: lines.length, months, till: months ? addMonths(base, months) : base, full, ahead: full - sum, sum, founding: found, part: found > 0 && !lines.every((x) => x.whole), after,
        coupon: best, balance: use, left: balance - use, total: after - (best?.off || 0) - use };
}

/** "Coupon RIG10, 10% off": the same words on the Pay page, on the receipt and for the super admin. Only "Coupon" when the code is not known. */
export const couponText = (c) => ['Coupon', c.code].filter(Boolean).join(' ') + (Number(c.value) ? `, ${c.kind === 'percent' ? `${Number(c.value)}%` : inr(Number(c.value))} off` : '');

/** The lines of the sum, for a quote of payQuote() or of the server. */
export function payRows(q) {
    const c = q.coupon;
    return [
        [`${s(q.count, 'rig')}, ${q.months ? periodText(q.months) : 'till the same date'}`, q.sum],
        q.founding ? [`${EARLY_ACCESS.foundingDiscountPct === 50 ? 'Half price' : `${EARLY_ACCESS.foundingDiscountPct}% off`}, ${q.part ? 'the rest of the first year' : 'first year'}`, -q.founding] : null,
        c ? [couponText(c), -c.off] : null,
        q.balance ? ['From my balance', -q.balance] : null
    ].filter(Boolean);
}

/** 124863 → "₹1,248.63". */
export const paiseText = (p) => `₹${(p / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** The UPI app link (GPay / PhonePe / Paytm open it). */
export function upiLink(amount, note = 'DrillRig rigs') {
    const q = new URLSearchParams({ pa: PLANS.upiId, pn: PLANS.upiName, am: Number.isInteger(amount) ? String(amount) : amount.toFixed(2), cu: 'INR', tn: note });
    return `upi://pay?${q.toString()}`;
}

/** 12 digits, spaces ignored; null when it is not a UTR. */
export function cleanUtr(v) {
    const d = String(v || '').replace(/\s/g, '');
    return /^\d{12}$/.test(d) ? d : null;
}

/** Days until the rig's free / paid time ends (negative = ended). */
export function daysToEnd(rig, now = Date.now()) {
    const end = Math.max(Date.parse(rig?.trial_ends_at || '') || 0, Date.parse(rig?.paid_until || '') || 0);
    return end ? Math.ceil((end - now) / 864e5) : null;
}

/** Rigs to remind about: ending within 15 days (or ended). Soonest first. */
export function rigsToRenew(rigs = [], now = Date.now()) {
    return rigs.filter((r) => r && !r.archived).map((r) => ({ rig: r, days: daysToEnd(r, now) }))
        .filter((x) => x.days !== null && x.days <= 15).sort((a, b) => a.days - b.days);
}
