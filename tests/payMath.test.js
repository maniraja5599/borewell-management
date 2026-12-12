import { describe, it, expect } from 'vitest';
import { payQuote, upiLink, cleanUtr, isFounding, rigsToRenew, daysToEnd } from '../src/features/pay/payMath.js';

describe('payMath', () => {
    it('no price yet: nothing can be paid', () => {
        expect(payQuote({ count: 1, months: 1, price: null })).toEqual({ ok: false, reason: 'price' });
        expect(payQuote({ count: 0, months: 1, price: 499 }).reason).toBe('rigs');
        expect(payQuote({ count: 1, months: 3, price: 499 }).reason).toBe('months');
    });
    it('2 rigs × 6 months, 10% ahead, founding 50%', () => {
        const q = payQuote({ count: 2, months: 6, price: 499, founding: true });
        expect(q.rows).toEqual([['2 rigs × 6 months × ₹499', 5988], ['Paying ahead · 10% off', -599], ['Founding member · 50% off', -2695]]);
        expect(q.total).toBe(2694);
        expect(q.perMonth).toBe(225);
    });
    it('1 rig × 1 month, not founding: full price', () => {
        const q = payQuote({ count: 1, months: 1, price: 499 });
        expect(q.rows).toHaveLength(1);
        expect(q.total).toBe(499);
    });
    it('UPI link and UTR', () => {
        const u = upiLink(2694);
        expect(u.startsWith('upi://pay?')).toBe(true);
        expect(u).toContain('pa=8300030123%40ybl');
        expect(u).toContain('am=2694');
        expect(cleanUtr('4345 1234 5678')).toBe('434512345678');
        expect(cleanUtr('12345')).toBe(null);
    });
    it('founding and reminders', () => {
        const apr = Date.parse('2027-04-10T10:00:00+05:30');
        expect(isFounding([], Date.parse('2027-01-01'))).toBe(true);
        expect(isFounding([{ trial_ends_at: '2027-03-31T18:29:59Z' }], apr)).toBe(true);
        expect(isFounding([{ trial_ends_at: '2027-05-09T00:00:00Z' }], apr)).toBe(false);
        const now = Date.parse('2027-03-25T10:00:00+05:30');
        const rigs = [{ id: 'a', trial_ends_at: '2027-03-31T18:29:59Z' }, { id: 'b', trial_ends_at: '2027-03-31T18:29:59Z', paid_until: '2027-09-30T18:29:59Z' }, { id: 'c', archived: true, trial_ends_at: '2027-03-26T00:00:00Z' }];
        expect(daysToEnd(rigs[0], now)).toBe(7);
        expect(rigsToRenew(rigs, now).map((x) => x.rig.id)).toEqual(['a']);
    });
});
