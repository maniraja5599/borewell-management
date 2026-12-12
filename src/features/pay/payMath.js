// 2 Charging, option A (owner, 13 Dec 2026): what an owner pays for some rigs and months.
// Pure. The price lives in src/config/plans.js (null = not decided yet: nothing can be paid).
// Founding members (joined during Free Early Access) keep EARLY_ACCESS.foundingDiscountPct off.
import { PLANS, EARLY_ACCESS, isEarlyAccess } from '../../config/plans.js';

/** Founding member: still in Early Access, or a rig whose trial ended by 30 April 2027 (joined by ~31 March). */
export function isFounding(rigs = [], now = Date.now()) {
    if (isEarlyAccess(now)) return true;
    const limit = Date.parse('2027-04-30T23:59:59+05:30');
    return rigs.some((r) => Date.parse(r?.trial_ends_at || '') <= limit);
}

/**
 * The bill for `count` rigs × `months`: { ok, price, rows: [[label, amount]], total, perMonth } or
 * { ok: false, reason } when the price is not set or nothing is chosen.
 */
export function payQuote({ count, months, price = PLANS.pricePerRigMonthlyInr, founding = false, periods = PLANS.periods }) {
    if (!(price > 0)) return { ok: false, reason: 'price' };
    if (!(count > 0)) return { ok: false, reason: 'rigs' };
    const p = periods.find((x) => x.months === months);
    if (!p) return { ok: false, reason: 'months' };
    const full = count * months * price;
    const ahead = Math.round((full * p.offPct) / 100);
    const afterAhead = full - ahead;
    const found = founding ? Math.round((afterAhead * EARLY_ACCESS.foundingDiscountPct) / 100) : 0;
    const total = afterAhead - found;
    const rows = [[`${count} rig${count === 1 ? '' : 's'} × ${months} month${months === 1 ? '' : 's'} × ₹${price.toLocaleString('en-IN')}`, full]];
    if (ahead) rows.push([`Paying ahead · ${p.offPct}% off`, -ahead]);
    if (found) rows.push([`Founding member · ${EARLY_ACCESS.foundingDiscountPct}% off`, -found]);
    return { ok: true, price, rows, total, perMonth: Math.round(total / months / count) };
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
