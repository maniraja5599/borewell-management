// Full report: the month table agrees with the Money page, and the bill list finds and groups.
import { describe, expect, it } from 'vitest';
import { findBills, groupBills, monthsWith, periodRows } from '../src/features/report/monthRows.js';
import { rangeFor } from '../src/features/report/reportMath.js';
import { moneyFor } from '../src/features/money/moneyMath.js';

const bill = (id, day, total, pays = [], x = {}) => ({ id, billNo: id, billDate: day, custName: 'Ravi', custPhone: '+91 98427 00001', custLocation: 'Omalur', rigId: 'r1', snapshot: { docType: 'INVOICE', grandTotal: total, totalDepth: 400 }, payments: pays.map(([date, amount, mode = 'Cash', y = {}]) => ({ date, amount, mode, ...y })), ...x });
const bills = [
    bill('A1', '2026-10-05', 90000, [['2026-10-05', 40000], ['2026-11-02', 50000]]),
    bill('A2', '2026-11-20', 60000, [['2026-11-20', 10000, 'UPI'], ['2026-11-21', 5000, 'Agent', { agentCommission: true }]], { custName: 'Kumar', custLocation: 'Erode' }),
    bill('A3', '2026-11-20', 70000, [], { rigId: 'r2' }),
    bill('A4', '2026-12-01', 80000, [['2026-12-01', 30000, 'Paid to rig'], ['2026-12-03', 50000]], { hire: { id: 'h1' } }),
    bill('A5', '2026-12-05', 1000, [], { deleted: true }),
    { ...bill('Q1', '2026-11-10', 99999), snapshot: { docType: 'QUOTATION', grandTotal: 99999 } }
];
const cash = [
    { id: 'c1', type: 'expense', category: 'food', amount: 800, date: '2026-11-03', rigId: 'r1' }, { id: 'c2', type: 'diesel', amount: 9200, date: '2026-11-04', rigId: 'r2' },
    { id: 'c3', type: 'handover', amount: 5000, date: '2026-11-05' }, { id: 'c4', type: 'wage', amount: 3000, date: '2026-12-02' },
    { id: 'c5', type: 'move', amount: 4000, date: '2026-11-06', rigId: 'r1' }, { id: 'c6', type: 'move', amount: -4000, date: '2026-11-06', rigId: 'r2' }
];
const pre = [{ id: 'bk', advanceOnly: true, snapshot: { docType: 'INVOICE' }, rigId: 'r1', billDate: '2026-12-04', payments: [{ date: '2026-12-04', amount: 2000, mode: 'Cash' }] }];
const all = { start: '2026-10-01', end: '2026-12-31' };

describe('periodRows', () => {
    it('is the same as the Money page, month by month, all rigs and one rig', () => {
        for (const rig of [null, 'r1', 'r2']) {
            const t = periodRows({ bills, pre, cash, rig, defaultRig: 'r1' }, all);
            for (const x of t.rows) {
                const m = moneyFor({ bills, pre, cash, month: x.key, rig, defaultRig: 'r1' });
                expect([rig, x.key, x.billed, x.got, x.spent, x.bores, x.due]).toEqual([rig, x.key, m.billed, m.got, m.spent, m.bores, m.toCollect]);
            }
        }
    });
    it('newest month first, adds up, left = got − spent', () => {
        const t = periodRows({ bills, pre, cash }, all);
        expect(t.by).toBe('month');
        expect(t.rows.map((x) => x.label)).toEqual(['Dec 2026', 'Nov 2026', 'Oct 2026']);
        expect(t.total).toMatchObject({ bills: 4, billed: 300000, got: 182000, spent: 43000, left: 139000 });
    });
    it('one month = day by day; only the chosen days count', () => {
        const t = periodRows({ bills, pre, cash }, { start: '2026-11-04', end: '2026-11-30' });
        expect(t.by).toBe('day');
        expect(t.rows.map((x) => x.key)).toEqual(['2026-11-20', '2026-11-04']); // the two moves of 6 Nov add up to nothing
        expect(t.total.spent).toBe(9200);
    });
    it('50,000 bills are quick', () => {
        const many = Array.from({ length: 50000 }, (_, i) => bill(`B${i}`, `2026-${String((i % 12) + 1).padStart(2, '0')}-15`, 1000, [[`2026-${String((i % 12) + 1).padStart(2, '0')}-16`, 1000]]));
        const t0 = performance.now();
        expect(periodRows({ bills: many }, { start: '2026-01-01', end: '2026-12-31' }).rows).toHaveLength(12);
        expect(performance.now() - t0).toBeLessThan(2500);
    });
});
describe('months, search, groups, dates', () => {
    it('months with something in them, not the future', () => {
        expect(monthsWith({ bills, cash }, '2026-12-29')).toEqual(['2026-12', '2026-11', '2026-10']);
        expect(monthsWith({}, '2026-12-29')).toEqual(['2026-12']);
    });
    it('finds by name, bill no, place, mobile; Not paid and Paid', () => {
        const live = bills.slice(0, 4);
        const ids = (x) => findBills(live, x).map((b) => b.id).join();
        expect([ids({ text: 'kum' }), ids({ text: 'a3' }), ids({ text: 'erode' }), ids({ text: '98427 0' }), ids({ text: 'zz' })]).toEqual(['A2', 'A3', 'A2', 'A1,A2,A3,A4', '']);
        expect([ids({ state: 'due' }), ids({ state: 'paid' }), ids({ state: 'due', text: 'ravi' })]).toEqual(['A2,A3', 'A1,A4', 'A3']);
    });
    it('groups by month, or by day in one month', () => {
        const live = bills.slice(0, 4).reverse();
        expect(groupBills(live, all).map((g) => [g.label, g.bills.length, g.billed, g.due])).toEqual([['Dec 2026', 1, 80000, 0], ['Nov 2026', 2, 130000, 115000], ['Oct 2026', 1, 90000, 0]]);
        expect(groupBills([bills[2], bills[1]], { start: '2026-11-01', end: '2026-11-30' })).toHaveLength(1);
    });
    it('a chosen month and the money year', () => {
        expect(rangeFor('month', '2026-12-29', { month: '2026-02' })).toMatchObject({ start: '2026-02-01', end: '2026-02-28', prev: { start: '2026-01-01', end: '2026-01-31' } });
        expect(rangeFor('month', '2026-12-29', { month: '2026-12' })).toMatchObject({ start: '2026-12-01', end: '2026-12-29', key: 'month' });
        expect(rangeFor('year', '2026-12-29')).toMatchObject({ start: '2026-04-01', end: '2026-12-29', prev: { start: '2025-04-01', end: '2025-12-29' } });
        expect(rangeFor('year', '2028-02-29')).toMatchObject({ start: '2027-04-01', prev: { start: '2026-04-01', end: '2027-02-28' } });
    });
});
