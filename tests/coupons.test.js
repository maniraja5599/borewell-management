import { describe, it, expect } from 'vitest';
import { offerText, couponState, ruleWords, suggestCode, couponProblem } from '../src/admin/couponsPage.js';

const NOW = Date.parse('2026-12-23T10:00:00+05:30');
const day = (s) => new Date(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
const free = { kind: 'days', value: 30, per_business: 1, min_rigs: 1, active: true, uses: 0, ends_at: '2027-01-22T23:59:59+05:30' };

describe('coupons', () => {
    it('says what a coupon gives', () => {
        expect(offerText(free)).toBe('30 free days');
        expect(offerText({ kind: 'percent', value: 10, bonus_days: 15 })).toBe('10% off + 15 free days');
        expect(offerText({ kind: 'flat', value: 100000 })).toBe('₹1,00,000 off');
        expect(offerText({ kind: 'days', value: 5, bonus_days: 9 })).toBe('5 free days'); // extra days only with % or ₹
    });
    it('knows where it is now', () => {
        expect(couponState(free, NOW)[1]).toBe('Live');
        expect(couponState({ ...free, active: false }, NOW)[1]).toBe('Off');
        expect(couponState({ ...free, ends_at: '2026-12-01T23:59:59+05:30' }, NOW)[1]).toBe('Expired');
        expect(couponState({ ...free, starts_at: '2026-12-30T00:00:00+05:30' }, NOW)[1]).toBe('Scheduled');
        expect(couponState({ ...free, max_uses: 2, uses: 2 }, NOW)[1]).toBe('Used up');
        expect(couponState({ ...free, ends_at: null }, NOW)[1]).toBe('Live');
    });
    it('puts the rules in one line', () => {
        const o = { now: NOW };
        expect(ruleWords(free, day, o)).toBe('Everyone, once each, till 22 Jan 2027');
        expect(ruleWords(free, day, { ...o, brief: true })).toBe('Everyone, till 22 Jan 2027');
        expect(ruleWords({ ...free, for_company: 'x', for_company_name: 'Anand borewell', max_uses: 9 }, day, o)).toBe('Only Anand borewell, once, till 22 Jan 2027');
        expect(ruleWords({ ...free, per_business: 2, max_uses: 200, new_only_days: 7, min_rigs: 3 }, day, o)).toBe('New businesses (7 days), 2 times each, 3 rigs or more, first 200, till 22 Jan 2027');
        expect(ruleWords({ ...free, ends_at: '2026-12-01T10:00:00+05:30' }, day, { ...o, brief: true })).toBe('Everyone, ended 1 Dec 2026');
    });
    it('makes a code that says the offer and is free', () => {
        expect(suggestCode({ kind: 'days', value: 30 })).toBe('FREE30');
        expect(suggestCode({ kind: 'days', value: 30 }, ['free30', 'FREE30B'])).toBe('FREE30C');
        expect(suggestCode({ kind: 'percent', value: 10, name: 'Anand borewell' })).toBe('ANAND10');
        expect(suggestCode({ kind: 'flat', value: 500, name: 'ஆனந்த் போர்வெல்' })).toBe('RS500');
        expect(suggestCode({ kind: 'percent', value: 10, name: 'Sri Lakshmi Venkateswara' })).toBe('SRI10');
        for (const value of [0, 1, 1000000]) for (const kind of ['days', 'percent', 'flat']) expect(suggestCode({ kind, value })).toMatch(/^[A-Z0-9]{3,20}$/);
    });
    it('stops a wrong form with plain words', () => {
        const f = { kind: 'days', value: 30, bonus: '', who: 'all', biz: null, ends: '2027-01-22', starts: '', code: 'FREE30', per: 1, rigs: 1, newOnly: '' };
        const say = (x) => couponProblem({ ...f, ...x }, '2026-12-23');
        expect(say({})).toBe('');
        expect(say({ value: 0 })).toMatch(/free days/);
        expect(say({ kind: 'percent', value: 101 })).toMatch(/1 to 100/);
        expect(say({ kind: 'percent', value: 10, bonus: 9999 })).toMatch(/Extra/);
        expect(say({ who: 'one' })).toMatch(/Pick the business/);
        expect(say({ ends: '' })).toMatch(/last day/);
        expect(say({ ends: '2026-12-22' })).toMatch(/already over/);
        expect(say({ ends: '2026-12-23' })).toBe('');
        expect(say({ starts: '2027-02-01' })).toMatch(/starts after/);
        expect(say({ code: 'A-1' })).toMatch(/3 to 20/);
        expect(say({ per: '' })).toMatch(/1 to 100/);
        expect(say({ rigs: 0 })).toMatch(/rigs/);
        expect(say({ newOnly: 9999 })).toMatch(/New businesses/);
    });
});
