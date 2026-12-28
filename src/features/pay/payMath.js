// 2 Charging, option A (owner, 13 Dec 2026): what an owner pays for some rigs and months.
// Pure. The prices, "early user", saved coupons and My balance come from the server (rewardsStore.js, SQL 0067); no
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

/**
 * The bill for the ticked rigs x `months`: { ok, rigs: [{ id, step, amount }], full (at the price of a month), ahead (saved), sum, founding,
 * after (before coupon and balance), coupon, balance, left, total } or { ok: false, reason } when there is no price or nothing is chosen.
 * founding: the half price of the first year is there; a rig can say how many of its 12 months are left (half). part: only some months of this payment are half.
 * rigs: every rig in use, first one first: [{ id, name, picked, ended, half }]. The place says the price: each further rig costs less (owner, 25 Dec 2026).
 * An earlier rig that has ended and is not ticked: the lower price is only next to rigs that run (reason 'first', name).
 * offers: [{ code, kind: 'percent' | 'flat', value }], oldest first. One coupon for one payment: the one that takes off the most.
 */
export function payQuote({ rigs = [], months, prices = null, founding = false, offers = [], balance = 0 }) {
    if (!prices) return { ok: false, reason: 'price' };
    const all = rigs.map((r, i) => ({ ...r, step: i + 1, month: stepPrice(prices, i + 1, 1) }));
    const mine = all.filter((r) => r.picked);
    if (!mine.length) return { ok: false, reason: 'rigs' };
    if (!PLANS.periods.some((x) => x.months === months)) return { ok: false, reason: 'months' };
    const over = all.find((r) => !r.picked && r.ended && mine.some((x) => x.step > r.step && x.month < r.month));
    if (over) return { ok: false, reason: 'first', name: over.name };
    const list = mine.map((r) => ({ id: r.id, step: r.step, amount: stepPrice(prices, r.step, months) }));
    const full = mine.reduce((n, r) => n + r.month * months, 0);
    const sum = list.reduce((n, r) => n + r.amount, 0);
    const inYear = founding ? mine.reduce((n, r, i) => n + list[i].amount * Math.min(months, r.half ?? 12), 0) : 0; // rupees x months still in the first year
    const found = Math.round((inYear * EARLY_ACCESS.foundingDiscountPct) / (100 * months));
    const after = sum - found;
    const best = offers.map((o) => ({ ...o, off: couponOff(o, after) })).reduce((a, b) => (b.off > (a?.off || 0) ? b : a), null);
    const use = Math.min(Math.max(balance, 0), after - (best?.off || 0));
    return { ok: true, rigs: list, count: mine.length, months, full, ahead: full - sum, sum, founding: found, part: inYear > 0 && inYear < sum * months, after, coupon: best, balance: use, left: balance - use, total: after - (best?.off || 0) - use };
}

/** The lines of the sum, for a quote of payQuote() or of the server. */
export function payRows(q) {
    const c = q.coupon;
    return [
        [`${s(q.count, 'rig')}, ${periodText(q.months)}`, q.sum],
        q.founding ? [`${EARLY_ACCESS.foundingDiscountPct === 50 ? 'Half price' : `${EARLY_ACCESS.foundingDiscountPct}% off`}, ${q.part ? 'the rest of the first year' : 'first year'}`, -q.founding] : null,
        c ? [`Coupon ${c.code}, ${c.kind === 'percent' ? `${Number(c.value)}%` : inr(Number(c.value))} off`, -c.off] : null,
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
