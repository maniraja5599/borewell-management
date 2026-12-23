import { describe, it, expect } from 'vitest';
import { moneyFor, profitTrend, groupOf, addMonths, moneyLine, monthLong } from '../src/features/money/moneyMath.js';
import { duesSummary } from '../src/features/home/homeMath.js';

const bill = (id, day, total, pays = [], extra = {}) => ({ id, billDate: day, custName: id, snapshot: { docType: 'INVOICE', grandTotal: total }, payments: pays, ...extra });
const bills = [
    bill('a', '2026-12-02', 100000, [{ date: '2026-12-02', amount: 60000 }], { rigId: 'r1' }),
    bill('b', '2026-12-05', 50000, [{ date: '2026-12-05', amount: 50000 }], { rigId: 'r2' }),
    bill('c', '2026-12-08', 30000, [], {}), // no rig: default rig r1
    bill('old', '2026-11-20', 40000, [{ date: '2026-11-20', amount: 10000 }, { date: '2026-12-03', amount: 30000 }], { rigId: 'r1' }),
    { id: 'q', billDate: '2026-12-09', snapshot: { docType: 'QUOTATION', grandTotal: 99999 } },
    bill('del', '2026-12-09', 77777, [], { deleted: true })
];
const cash = [
    { type: 'diesel', amount: 20000, date: '2026-12-03', rigId: 'r1' },
    { type: 'wage', amount: 8000, date: '2026-12-04', rigId: 'r1' },
    { type: 'advance', amount: 2000, date: '2026-12-04', rigId: 'r2' },
    { type: 'expense', category: 'loan_emi', amount: 28000, date: '2026-12-05', rigId: 'r1' },
    { type: 'expense', category: 'vehicle_papers', amount: 4500, date: '2026-12-06', rigId: 'r1' },
    { type: 'expense', category: 'spares', amount: 1500, date: '2026-12-06', rigId: 'r2' },
    { type: 'expense', category: 'food', amount: 700, date: '2026-12-06', rigId: null }, // office
    { type: 'in', amount: 50000, date: '2026-12-06' }, // cash moved, not spent
    { type: 'handover', amount: 9000, date: '2026-12-06' },
    { type: 'diesel', amount: 9999, date: '2026-11-30', rigId: 'r1' }
];

describe('moneyMath', () => {
    it('groups spending', () => {
        expect(groupOf({ type: 'expense', category: 'vehicle_service', amount: 1 })).toBe('service');
        expect(groupOf({ type: 'in', amount: 5 })).toBe(null);
        expect(groupOf({ type: 'diesel', amount: 0 })).toBe(null);
    });
    it('all rigs: billed, got, to collect, spent by group, profit', () => {
        const x = moneyFor({ bills, cash, month: '2026-12', defaultRig: 'r1' });
        expect(x.billed).toBe(180000);
        expect(x.bores).toBe(3);
        expect(x.got).toBe(60000 + 50000 + 30000);
        expect(x.toCollect).toBe(40000 + 30000);
        expect(x.dueCount).toBe(2);
        expect(x.spent).toBe(20000 + 8000 + 2000 + 28000 + 4500 + 1500 + 700);
        expect(x.profit).toBe(180000 - 64700);
        expect(x.groups[0]).toMatchObject({ key: 'emi', amount: 28000 });
        expect(x.groups.map((g) => g.key)).toEqual(['emi', 'diesel', 'wages', 'papers', 'service', 'other']);
    });
    it('two customers with one name are two (as on Home); one customer on two bills is one', () => {
        const two = [bill('a', '2026-12-02', 100, [], { custName: 'Ravi', custPhone: '+91 98427 11111' }), bill('b', '2026-12-03', 100, [], { custName: 'Ravi', custPhone: '98427 22222' }), bill('c', '2026-12-04', 100, [], { custName: ' ravi ', custPhone: '9842711111' })];
        expect(moneyFor({ bills: two, cash: [], month: '2026-12' }).dueCount).toBe(2);
        expect(duesSummary(two, '2026-12-23').count).toBe(2);
    });
    it('one rig: default rig takes bills without a rig; office money stays out', () => {
        const r1 = moneyFor({ bills, cash, month: '2026-12', rig: 'r1', defaultRig: 'r1' });
        expect(r1.billed).toBe(130000);
        expect(r1.spent).toBe(20000 + 8000 + 28000 + 4500);
        expect(r1.got).toBe(60000 + 30000);
        const r2 = moneyFor({ bills, cash, month: '2026-12', rig: 'r2', defaultRig: 'r1' });
        expect(r2.profit).toBe(50000 - 3500);
    });
    it('trend and months', () => {
        expect(addMonths('2026-01', -1)).toBe('2025-12');
        expect(monthLong('2026-12')).toBe('Dec 2026');
        const t = profitTrend({ bills, cash, month: '2026-12', defaultRig: 'r1', n: 2 });
        expect(t.map((m) => m.month)).toEqual(['2026-11', '2026-12']);
        expect(t[0].profit).toBe(40000 - 9999);
    });
    it('short line', () => {
        expect(moneyLine(moneyFor({ month: '2026-12' }))).toBe('No bills or expenses yet this month');
        expect(moneyLine(moneyFor({ bills, cash, month: '2026-12', defaultRig: 'r1' }))).toBe('profit ₹1,15,300 · ₹70,000 to collect');
    });
});
