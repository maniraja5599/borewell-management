// 2 Charging, option A (owner, 13 Dec 2026): what an owner pays for some rigs and months.
// Pure. The price, "early user", saved coupons and My balance come from the server (rewardsStore.js, SQL 0058); no
// price = not decided yet: nothing can be paid. The server works out the same sum itself (drillrig.pay_sum) and only
// its answer counts; tests/sqlReferRupees.test.js keeps the two equal.
import { PLANS, EARLY_ACCESS } from '../../config/plans.js';

const inr = (n) => `₹${n.toLocaleString('en-IN')}`;
const s = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** Rupees one saved coupon takes off `amount`. */
const couponOff = (o, amount) => Math.min(amount, Math.round(o.kind === 'percent' ? (amount * o.value) / 100 : Number(o.value)));

/**
 * The bill for `count` rigs × `months`: { ok, price, rows: [[label, amount]], after (before coupon and balance), coupon,
 * balance, left, total, perMonth } or { ok: false, reason } when the price is not set or nothing is chosen.
 * price = the first rig of the business, more = every further rig (null = the same); first: the first rig is one of the `count`;
 * ended: the name of the first rig when it has ended and is not one of them: the lower price is only next to a first rig that runs.
 * offers: [{ code, kind: 'percent' | 'flat', value }], oldest first. One coupon for one payment: the one that takes off the most.
 */
export function payQuote({ count, months, price = null, more = null, first = true, ended = '', founding = false, offers = [], balance = 0 }) {
    if (!(price > 0)) return { ok: false, reason: 'price' };
    if (!(count > 0)) return { ok: false, reason: 'rigs' };
    const p = PLANS.periods.find((x) => x.months === months);
    if (!p) return { ok: false, reason: 'months' };
    const further = more > 0 && more < price ? more : price;
    if (ended && !first && further < price) return { ok: false, reason: 'first', name: ended };
    const full = months * (further * count + (first ? price - further : 0));
    const ahead = Math.round((full * p.offPct) / 100);
    const found = founding ? Math.round(((full - ahead) * EARLY_ACCESS.foundingDiscountPct) / 100) : 0;
    const after = full - ahead - found;
    const best = offers.map((o) => ({ ...o, off: couponOff(o, after) })).reduce((a, b) => (b.off > (a?.off || 0) ? b : a), null);
    const use = Math.min(Math.max(balance, 0), after - (best?.off || 0));
    return { ok: true, price, more: further, count, months, full, ahead, founding: found, after, coupon: best, balance: use, left: balance - use, total: after - (best?.off || 0) - use, perMonth: Math.round(after / months / count) };
}

/** The lines of the sum, for a quote of payQuote() or of the server. */
export function payRows(q) {
    const c = q.coupon;
    const each = q.full / q.months / q.count; // two prices in one sum: what all of them cost a month
    const name = q.count === 1 && q.months === 1 ? 'Rig fee'
        : q.count > 1 && q.more < q.price ? `${s(q.count, 'rig')}${q.months > 1 ? `, ${inr(q.full / q.months)} × ${s(q.months, 'month')}` : ''}`
        : `${s(q.count, 'rig')} × ${s(q.months, 'month')} × ${inr(each)}`;
    return [
        [name, q.full],
        q.ahead ? [`Paying ahead, ${PLANS.periods.find((x) => x.months === q.months)?.offPct}% off`, -q.ahead] : null,
        q.founding ? [EARLY_ACCESS.foundingDiscountPct === 50 ? 'Early user, half price' : `Early user, ${EARLY_ACCESS.foundingDiscountPct}% off`, -q.founding] : null,
        c ? [`Coupon ${c.code}, ${c.kind === 'percent' ? `${Number(c.value)}%` : inr(Number(c.value))} off`, -c.off] : null,
        q.balance ? ['From my balance', -q.balance] : null
    ].filter(Boolean);
}

/** The UPI app link (GPay / PhonePe / Paytm open it). */
export function upiLink(amount, note = 'DrillRig rigs') {
    const q = new URLSearchParams({ pa: PLANS.upiId, pn: PLANS.upiName, am: String(amount), cu: 'INR', tn: note });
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
