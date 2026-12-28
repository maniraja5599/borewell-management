import { describe, it, expect } from 'vitest';
import { addMonths, oneDate, payQuote, payRows, stepPrice, upiLink, cleanUtr, rigsToRenew, daysToEnd } from '../src/features/pay/payMath.js';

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
        const q = payQuote({ rigs: R(3), months: 12, prices: PRICES, plan: { early: true }, offers, balance: 300 });
        expect(payRows(q)).toEqual([['3 rigs, 1 year', 4997], ['Half price, first year', -2500], ['Coupon RIG10, 10% off', -250], ['From my balance', -300]]);
        expect(q).toMatchObject({ full: 7164, ahead: 2167, after: 2497, left: 0, total: 1947 });
        const one = payQuote({ rigs: R(1), months: 1, prices: PRICES, plan: { early: true }, offers, balance: 300 });
        expect(payRows(one)[0]).toEqual(['1 rig, 1 month', 299]);
        expect(one).toMatchObject({ coupon: { code: 'FLAT75', off: 75 }, balance: 74, left: 226, total: 0 });
        expect(payQuote({ rigs: R(1), months: 1, prices: flat(50), offers }).total).toBe(0); // ₹75 off a ₹50 fee
    });
    const now = Date.parse('2027-06-05T06:00:00Z'); const END = '2028-03-31T18:29:59Z';
    const on = (id, paid_until = END, picked = true) => ({ id, picked, trial_ends_at: '2027-03-31T18:29:59Z', paid_until });
    it('half price only in the first year of the business, one date for all rigs (owner, 28 Dec 2026)', () => {
        const pay = (half_until, months, rigs = R(1)) => payQuote({ rigs, months, prices: PRICES, plan: { early: true, half_until }, now });
        expect(pay(null, 12).total).toBe(1249); expect(pay('2027-01-01T00:00:00Z', 12).total).toBe(2499); // nothing paid yet: the year starts now; long over: the full price
        const late = pay(addMonths(now, 3), 12); // three of these twelve months are in the first year
        expect(late.total).toBe(2499 - Math.round((2499 * 3) / 24)); expect(payRows(late)[1]).toEqual(['Half price, the rest of the first year', -312]);
        expect(pay(now, 12, R(2)).total).toBe(3998); // a new second rig has no first year of its own
        expect(payRows(pay('2027-01-01T00:00:00Z', 12))).toEqual([['1 rig, 1 year', 2499]]);
    });
    it('the price goes by the count, not by the lorry: two ticked rigs of five pay the first and the second price', () => {
        const q = payQuote({ rigs: R(5, [2, 5]), months: 1, prices: PRICES, now });
        expect(q.rigs.map((x) => [x.id, x.step, x.pay])).toEqual([['r2', 1, 299], ['r5', 2, 179]]); expect(q.total).toBe(478);
    });
    it('a new rig pays only its days till the date of the others', () => {
        const q = payQuote({ rigs: [on('a', END, false), on('n', null)], months: 0, prices: PRICES, plan: { period: 12 }, now });
        expect(q).toMatchObject({ ok: true, count: 1, till: Date.parse(END) }); expect(q.rigs[0]).toMatchObject({ step: 2, days: 301, gap: Math.round((1499 * 301) / 365) });
        expect(payQuote({ rigs: [on('a'), on('b')], months: 0, prices: PRICES, now }).reason).toBe('none'); // nobody is behind
        expect(payQuote({ rigs: R(2), months: 0, prices: PRICES, now }).reason).toBe('none'); // no date to pay up to
        const last = payQuote({ rigs: [on('a', END, false), on('n', null)], months: 0, prices: PRICES, plan: { period: 12 }, now: Date.parse('2028-03-26T06:00:00Z') });
        expect(last.total).toBe(179); // a yearly plan: never less than a month
    });
    it('renewing: every ticked rig ends on the same day, and a rig that is behind pays its days too', () => {
        const q = payQuote({ rigs: [on('a'), on('n', null)], months: 12, prices: PRICES, now });
        expect(new Date(q.till).toISOString().slice(0, 10)).toBe('2029-03-31'); expect(q.rigs.map((x) => x.days)).toEqual([0, 301]);
        expect(q.total).toBe(2499 + 1499 + Math.round((1499 * 301) / 365));
    });
    it('one date: who runs till then, who is behind, whose paid place waits', () => {
        const d = oneDate([on('a'), on('b', '2027-09-30T18:29:59Z'), on('n', null), { ...on('h'), archived: true }, { ...on('x', null), archived: true }], now);
        expect([d.till, d.on.map((r) => r.id), d.short.map((r) => r.id), d.idle.map((r) => r.id)]).toEqual([Date.parse(END), ['a'], ['b', 'n'], ['h']]);
        expect(oneDate([on('a', null)], now)).toMatchObject({ till: 0, short: [] }); // only free time: nobody is behind
        expect(new Date(addMonths(Date.parse('2027-01-31T12:00:00Z'), 1)).toISOString()).toBe('2027-02-28T12:00:00.000Z');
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
