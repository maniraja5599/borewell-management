import { describe, it, expect } from 'vitest';
import { hasFirstBill, daysSince, duesSummary, workFor, todayFor, chartMonths, depthByPlace, shortInr, balanceOf, pctOf, bitPct, barTone } from '../src/features/home/homeMath.js';

const bill = (id, day, total, paid, extra = {}) => ({
    id, billDate: day, custName: extra.name || `C${id}`, custPhone: extra.phone || '', customerId: extra.cid || null,
    snapshot: { docType: extra.quote ? 'QUOTATION' : 'INVOICE', grandTotal: total, totalDepth: extra.ft || 0 },
    payments: paid ? [{ amount: paid, date: day }] : [], ...(extra.deleted ? { deleted: true } : {})
});

describe('Home: first bill', () => {
    it('no bills → no Home', () => { expect(hasFirstBill([])).toBe(false); expect(hasFirstBill(null)).toBe(false); });
    it('a quotation counts as the first bill; a deleted one does not', () => {
        expect(hasFirstBill([bill('a', '2026-12-01', 1000, 0, { quote: true })])).toBe(true);
        expect(hasFirstBill([bill('a', '2026-12-01', 1000, 0, { deleted: true })])).toBe(false);
    });
});

describe('Home: who owes money', () => {
    const today = '2026-12-19';
    const bills = [
        bill('1', '2026-09-01', 85000, 0, { name: 'Murugan', phone: '98427 12345', cid: 'c1' }), // 109 days
        bill('2', '2026-11-05', 70000, 8000, { name: 'Selvi' }), // 44 days, 62,000 due
        bill('3', '2026-12-10', 48500, 0, { name: 'Ravi' }), // 9 days
        bill('4', '2026-12-12', 30000, 0, { name: 'Murugan', phone: '+91 9842712345' }), // same customer
        bill('5', '2026-12-01', 50000, 50000, { name: 'Paid' }),
        bill('6', '2026-12-01', 9000, 0, { name: 'Quote', quote: true })
    ];
    const d = duesSummary(bills, today);
    it('totals only final bills with money due', () => { expect(d.total).toBe(85000 + 62000 + 48500 + 30000); expect(d.count).toBe(3); });
    it('one row per customer (same name and phone), oldest first', () => {
        expect(d.customers.map((c) => c.name)).toEqual(['Murugan', 'Selvi', 'Ravi']);
        expect(d.customers[0]).toMatchObject({ due: 115000, bills: 2, days: 109, custId: 'c1' });
    });
    it('splits by age: 0–30, 31–90, over 90 days', () => {
        expect(d.buckets).toEqual({ fresh: 48500 + 30000, mid: 62000, old: 85000 });
        expect(d.over90).toBe(1);
    });
    it('days since a bill day', () => { expect(daysSince('2026-12-18', today)).toBe(1); expect(daysSince('', today)).toBe(0); expect(daysSince('2027-01-01', today)).toBe(0); });
});

describe('Home: work and months', () => {
    const bills = [bill('1', '2026-12-02', 60000, 0, { ft: 600 }), bill('2', '2026-12-09', 40000, 0, { ft: 400 }), bill('3', '2026-11-20', 30000, 0, { ft: 300 }), bill('4', '2026-12-09', 9000, 0, { ft: 100, quote: true })];
    const cash = [{ type: 'diesel', amount: 18000, date: '2026-12-03' }, { type: 'expense', category: 'food', amount: 500, date: '2026-12-03' }];
    it('bores, feet, ₹ per ft and diesel per ft in the month', () => {
        expect(workFor({ bills, cash, month: '2026-12' })).toMatchObject({ bores: 2, feet: 1000, billed: 100000, avgDepth: 500, perFt: 100, diesel: 18000, dieselPerFt: 18 });
    });
    it('no work → zeros, no divide by zero', () => { expect(workFor({ bills, cash: [], month: '2026-10' })).toMatchObject({ bores: 0, feet: 0, perFt: 0, dieselPerFt: 0 }); });
    it('today: final bills, payments dated today, money spent today', () => {
        const day = '2026-12-09';
        expect(todayFor({ bills, cash: [...cash, { type: 'wage', amount: 700, date: day }, { type: 'in', amount: 999, date: day }], day })).toEqual({ bores: 1, feet: 400, got: 0, spent: 700, split: { diesel: 0, staff: 700, other: 0 } });
        const more = [{ type: 'diesel', amount: 4000, date: day }, { type: 'advance', amount: 2000, date: day }, { type: 'expense', category: 'food', amount: 300, date: day }, { type: 'diesel', amount: 9, date: '2026-12-08' }, { type: 'diesel', amount: 50, date: day, deleted: true }];
        expect(todayFor({ bills, cash: more, day })).toMatchObject({ spent: 6300, split: { diesel: 4000, staff: 2000, other: 300 } });
        const paid = [{ ...bills[2], payments: [{ amount: 5000, date: day }, { amount: 100, date: '2026-12-01' }] }];
        expect(todayFor({ bills: paid, cash: [], day })).toEqual({ bores: 0, feet: 0, got: 5000, spent: 0, split: { diesel: 0, staff: 0, other: 0 } });
    });
    it('chart months: end now; an older month is the last one', () => {
        expect(chartMonths('2026-10', '2026-12')).toEqual(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
        expect(chartMonths('2026-07', '2026-12').at(-1)).toBe('2026-12');
        expect(chartMonths('2026-06', '2026-12').at(-1)).toBe('2026-06');
    });
    it('average depth by place: same place in any letters, most bores first', () => {
        const b = [bill('1', '2026-12-02', 1, 0, { ft: 600 }), bill('2', '2026-12-03', 1, 0, { ft: 500 }), bill('3', '2026-12-03', 1, 0, { ft: 900 }), bill('4', '2026-12-03', 1, 0, { ft: 100, quote: true })];
        ['Rasipuram', ' rasipuram ', 'Mohanur', 'Mohanur'].forEach((x, i) => { b[i].custLocation = x; });
        expect(depthByPlace(b)).toEqual([{ place: 'Rasipuram', n: 2, avg: 550 }, { place: 'Mohanur', n: 1, avg: 900 }]);
    });
});

describe('Home: short money for the boxes', () => {
    it.each([[372500, '₹3.73L'], [485200, '₹4.85L'], [100000, '₹1L'], [72000, '₹72K'], [1500, '₹1.5K'], [950, '₹950'], [-42000, '−₹42K'], [0, '₹0'], [12500000, '₹1.25Cr']])('%s → %s', (n, s) => {
        expect(shortInr(n)).toBe(s);
    });
});

describe('Home v3 bars and balance (owner 19 Dec 2026)', () => {
    it('balance = got − spent', () => {
        expect(balanceOf({ got: 60000, spent: 20000 })).toBe(40000);
        expect(balanceOf({ got: 0, spent: 5000 })).toBe(-5000);
        expect(balanceOf(null)).toBe(0);
    });
    it('pctOf clamps 0..100, null without a whole', () => {
        expect(pctOf(50, 200)).toBe(25);
        expect(pctOf(300, 200)).toBe(100);
        expect(pctOf(-5, 200)).toBe(0);
        expect(pctOf(5, 0)).toBeNull();
    });
    it('bitPct: 165 = full, 160 = empty, null when size not known', () => {
        expect(bitPct(165)).toBe(100);
        expect(bitPct(162.5)).toBe(50);
        expect(bitPct(160)).toBe(0);
        expect(bitPct(158)).toBe(0);
        expect(bitPct(null)).toBeNull();
        expect(bitPct(162, 165, 158)).toBe(57);
    });
    it('barTone: red ≤20, amber <40, else green', () => {
        expect(barTone(10)).toBe('is-red');
        expect(barTone(30)).toBe('is-amber');
        expect(barTone(80)).toBe('is-green');
        expect(barTone(null)).toBe('');
    });
});
