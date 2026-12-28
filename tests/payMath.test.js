import { describe, it, expect } from 'vitest';
import { payQuote, payRows, stepPrice, upiLink, cleanUtr, rigsToRenew, daysToEnd } from '../src/features/pay/payMath.js';

const PRICES = { month: [299, 179, 119, 99], year: [2499, 1499, 999, 799] }; // the owner's four steps, 25 Dec 2026
/** n rigs in use; pick = the ticked places. */
const R = (n, pick = null, ended = []) => Array.from({ length: n }, (_, i) => ({ id: `r${i + 1}`, name: `Rig ${i + 1}`, picked: !pick || pick.includes(i + 1), ended: ended.includes(i + 1) }));
const flat = (m) => ({ month: [m], year: [m * 10] });

describe('payMath', () => {
    it('no price yet: nothing can be paid', () => {
        expect(payQuote({ rigs: R(1), months: 1 })).toEqual({ ok: false, reason: 'price' });
        expect(payQuote({ rigs: R(2, []), months: 1, prices: PRICES }).reason).toBe('rigs');
        expect(payQuote({ rigs: R(1), months: 3, prices: PRICES }).reason).toBe('months');
    });
    it('each further rig costs less; the fourth price is for every rig after it (canvas boards 17, 17A)', () => {
        const year = (n) => payQuote({ rigs: R(n), months: 12, prices: PRICES }).total;
        expect([1, 2, 3, 4, 5, 10].map(year)).toEqual([2499, 3998, 4997, 5796, 6595, 10590]);
        const month = (n) => payQuote({ rigs: R(n), months: 1, prices: PRICES }).total;
        expect([1, 2, 3, 4, 5, 10].map(month)).toEqual([299, 478, 597, 696, 795, 1290]);
        expect([1, 2, 3, 4, 9].map((k) => stepPrice(PRICES, k, 6))).toEqual([1615, 967, 643, 535, 535]);
        // one more rig always costs more in all, and paying longer never costs more than paying each month
        for (const m of [1, 6, 12]) for (let n = 1; n < 40; n++) { const [a, b] = [n, n + 1].map((k) => payQuote({ rigs: R(k), months: m, prices: PRICES })); expect(b.total).toBeGreaterThan(a.total); expect(a.sum).toBeLessThanOrEqual(a.full); }
    });
    it('the lines: rigs and time, early user, one coupon (the best one), then My balance, never below zero', () => {
        const offers = [{ code: 'FLAT75', kind: 'flat', value: 75 }, { code: 'RIG10', kind: 'percent', value: 10 }];
        const q = payQuote({ rigs: R(3), months: 12, prices: PRICES, founding: true, offers, balance: 300 });
        expect(payRows(q)).toEqual([['3 rigs, 1 year', 4997], ['Half price, first year', -2499], ['Coupon RIG10, 10% off', -250], ['From my balance', -300]]);
        expect(q).toMatchObject({ full: 7164, ahead: 2167, after: 2498, left: 0, total: 1948 });
        const one = payQuote({ rigs: R(1), months: 1, prices: PRICES, founding: true, offers, balance: 300 });
        expect(payRows(one)[0]).toEqual(['1 rig, 1 month', 299]);
        expect(one).toMatchObject({ coupon: { code: 'FLAT75', off: 75 }, balance: 74, left: 226, total: 0 });
        expect(payQuote({ rigs: R(1), months: 1, prices: flat(50), offers }).total).toBe(0); // ₹75 off a ₹50 fee
    });
    it('half price only for the first 12 paid months of a rig, then the full price (owner, 28 Dec 2026)', () => {
        const pay = (left, months) => payQuote({ rigs: R(1).map((r) => ({ ...r, half: left })), months, prices: PRICES, founding: true });
        expect([[12, 12], [0, 12], [12, 1], [1, 1], [0, 1]].map(([l, m]) => pay(l, m).total)).toEqual([1249, 2499, 149, 149, 299]);
        const late = pay(3, 12); // nine months were paid one by one: only three of these twelve are half
        expect(late.total).toBe(2499 - Math.round((2499 * 3) / 24));
        expect(payRows(late)[1]).toEqual(['Half price, the rest of the first year', -312]);
        const two = payQuote({ rigs: R(2).map((r, i) => ({ ...r, half: i ? 12 : 0 })), months: 12, prices: PRICES, founding: true }); // a new second rig has its own first year
        expect(two.total).toBe(2499 + 1499 - 750);
        expect(payRows(pay(0, 12))).toEqual([['1 rig, 1 year', 2499]]);
    });
    it('only some rigs: each at the price of its own place', () => {
        const q = payQuote({ rigs: R(5, [2, 5]), months: 1, prices: PRICES });
        expect(q.rigs).toEqual([{ id: 'r2', step: 2, amount: 179 }, { id: 'r5', step: 5, amount: 99 }]);
        expect(q.total).toBe(278);
    });
    it('an earlier rig has ended and is not ticked: no lower price next to it', () => {
        expect(payQuote({ rigs: R(3, [3], [2]), months: 6, prices: PRICES })).toEqual({ ok: false, reason: 'first', name: 'Rig 2' });
        expect(payQuote({ rigs: R(3, [2, 3], [2]), months: 6, prices: PRICES }).ok).toBe(true);
        expect(payQuote({ rigs: R(3, [1], [2, 3]), months: 6, prices: PRICES }).ok).toBe(true); // later ones may wait
        expect(payQuote({ rigs: R(6, [6], [4, 5]), months: 6, prices: PRICES }).total).toBe(535); // the same price: nothing to gain
        expect(payQuote({ rigs: R(3, [3], [1]), months: 1, prices: flat(299) }).total).toBe(299);
    });
    it('UPI link and UTR', () => {
        const u = upiLink(2694);
        expect(u.startsWith('upi://pay?')).toBe(true);
        expect(u).toContain('pa=manirajacanara%40ybl');
        expect(u).toContain('am=2694');
        expect(cleanUtr('4345 1234 5678')).toBe('434512345678');
        expect(cleanUtr('12345')).toBe(null);
    });
    it('reminders', () => {
        const now = Date.parse('2027-03-25T10:00:00+05:30');
        const rigs = [{ id: 'a', trial_ends_at: '2027-03-31T18:29:59Z' }, { id: 'b', trial_ends_at: '2027-03-31T18:29:59Z', paid_until: '2027-09-30T18:29:59Z' }, { id: 'c', archived: true, trial_ends_at: '2027-03-26T00:00:00Z' }];
        expect(daysToEnd(rigs[0], now)).toBe(7);
        expect(rigsToRenew(rigs, now).map((x) => x.rig.id)).toEqual(['a']);
    });
});
