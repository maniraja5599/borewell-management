import { describe, it, expect } from 'vitest';
import { payQuote, payRows, upiLink, cleanUtr, rigsToRenew, daysToEnd } from '../src/features/pay/payMath.js';

describe('payMath', () => {
    it('no price yet: nothing can be paid', () => {
        expect(payQuote({ count: 1, months: 1, price: null })).toEqual({ ok: false, reason: 'price' });
        expect(payQuote({ count: 0, months: 1, price: 499 }).reason).toBe('rigs');
        expect(payQuote({ count: 1, months: 3, price: 499 }).reason).toBe('months');
    });
    it('2 rigs × 6 months, 10% ahead, founding 50%', () => {
        const q = payQuote({ count: 2, months: 6, price: 499, founding: true });
        expect(payRows(q)).toEqual([['2 rigs × 6 months × ₹499', 5988], ['Paying ahead, 10% off', -599], ['Early user, half price', -2695]]);
        expect(q.total).toBe(2694);
        expect(q.perMonth).toBe(225);
    });
    it('1 rig × 1 month, not founding: full price', () => {
        const q = payQuote({ count: 1, months: 1, price: 499 });
        expect(payRows(q)).toEqual([['Rig fee', 499]]);
        expect(q.total).toBe(499);
    });
    it('one coupon (the best one), then My balance, never below zero (the server says the same: sqlReferRupees)', () => {
        const offers = [{ code: 'FLAT75', kind: 'flat', value: 75 }, { code: 'RIG10', kind: 'percent', value: 10 }];
        const q = payQuote({ count: 3, months: 6, price: 299, founding: true, offers, balance: 300 });
        expect(payRows(q)).toEqual([['3 rigs × 6 months × ₹299', 5382], ['Paying ahead, 10% off', -538], ['Early user, half price', -2422], ['Coupon RIG10, 10% off', -242], ['From my balance', -300]]);
        expect(q).toMatchObject({ total: 1880, left: 0, perMonth: 135 });
        const one = payQuote({ count: 1, months: 1, price: 299, founding: true, offers, balance: 300 });
        expect(one).toMatchObject({ coupon: { code: 'FLAT75', off: 75 }, balance: 74, left: 226, total: 0 });
        expect(payQuote({ count: 1, months: 1, price: 50, offers }).total).toBe(0); // ₹75 off a ₹50 fee
    });
    it('a further rig costs less (owner, 25 Dec 2026: 299 and 199 are only examples)', () => {
        const two = payQuote({ count: 2, months: 1, price: 299, more: 199, founding: true });
        expect(payRows(two)).toEqual([['2 rigs', 498], ['Early user, half price', -249]]);
        expect(two.total).toBe(249);
        expect(payRows(payQuote({ count: 4, months: 6, price: 299, more: 199 }))[0]).toEqual(['4 rigs, ₹896 × 6 months', 5376]);
        expect(payRows(payQuote({ count: 1, months: 6, price: 299, more: 199, first: false }))[0]).toEqual(['1 rig × 6 months × ₹199', 1194]);
        // the first rig has ended and is not paid with it: no lower price on its own
        expect(payQuote({ count: 1, months: 6, price: 299, more: 199, first: false, ended: 'Rig 1' })).toEqual({ ok: false, reason: 'first', name: 'Rig 1' });
        expect(payQuote({ count: 1, months: 6, price: 299, first: false, ended: 'Rig 1' }).total).toBe(1615);
    });
    it('UPI link and UTR', () => {
        const u = upiLink(2694);
        expect(u.startsWith('upi://pay?')).toBe(true);
        expect(u).toContain('pa=8300030123%40ybl');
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
