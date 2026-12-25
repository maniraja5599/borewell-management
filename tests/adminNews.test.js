import { describe, it, expect } from 'vitest';
import { newsItem } from '../src/admin/newsCard.js';
import { referState, referRank, toCheck } from '../src/admin/referralsPage.js';

const money = (m) => `₹${m || 0}`;
const from = (d) => new Date(Date.now() + d * 864e5).toISOString();
const x = (o) => ({ status: 'pending', need_bills: 6, bills: 6, need_paid: 300, paid: 0, free_from: from(-1), ...o });

describe('news card of the super admin', () => {
    it('uses the words of the phone message and opens the right page', () => {
        expect(newsItem({ id: 1, kind: 'adm_pay', data: { id: 9, amount: 900, business: 'Sri' } })).toMatchObject({ title: '₹900 payment to check', tab: 'payments', biz: null });
        expect(newsItem({ id: 2, kind: 'adm_user', data: { id: 'c1', business: 'Sri', n: 2 } })).toMatchObject({ title: 'New: Sri', tab: 'overview', biz: 'c1' });
        expect(newsItem({ id: 3, kind: 'adm_error', data: { id: 'ab', people: 2 } }).tab).toBe('errors');
    });
    it('leaves out what it does not know', () => {
        for (const r of [null, {}, { kind: 'adm_later', data: {} }, { kind: 'adm_user' }]) expect(() => newsItem(r)).not.toThrow();
        expect(newsItem({ kind: 'adm_later' })).toBe(null);
    });
});

describe('referrals of the super admin', () => {
    it('says where a friend stands', () => {
        const s = (o) => referState(x(o), money)[0];
        expect(s({ bills: 4 })).toBe('4 of 6 bills');
        expect(s({ other_day: true })).toBe('1 more day');
        expect(s({ free_from: from(2.5) })).toBe('3 more days');
        expect(s({})).toBe('Payment pending');
        expect(s({ paid: 300, check: true })).toBe('Check first');
        expect(s({ status: 'rewarded', referrer_rupees: 300 })).toBe('+₹300');
        expect(s({ status: 'rejected' })).toBe('Not counted');
        expect(s({ need_paid: null })).toBe('Comes today'); // joined before 0065
    });
    it('puts the closest first and counts what needs a look', () => {
        const rows = [x({ id: 1, bills: 1 }), x({ id: 2 }), x({ id: 3, free_from: from(5) }), x({ id: 4, bills: 5 })];
        expect(rows.sort((a, b) => referRank(a) - referRank(b)).map((r) => r.id)).toEqual([2, 3, 4, 1]);
        expect(toCheck({ rows: [x({ check: true }), x({ check: true, status: 'rewarded' }), x({})] })).toBe(1);
        expect(toCheck(null)).toBe(0);
    });
});
