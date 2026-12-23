// Stock and its value moved from one rig to another (23 Dec 2026): both rigs change, the company never does.
import { describe, it, expect } from 'vitest';
import { makeMove, withoutMove, moveTitle, lastItemCost, isMove } from '../src/features/stock/moveMath.js';
import { stockSummary } from '../src/features/stock/stockMath.js';
import { itemStock } from '../src/features/stock/otherStockMath.js';
import { pipeReport, dieselByRig, dieselByVehicle, dieselMonth } from '../src/features/stock/stockHubMath.js';
import { spendSummary, daySpend, holders, cashBook } from '../src/features/cash/cashMath.js';
import { moneyFor } from '../src/features/money/moneyMath.js';
import { expensesReport } from '../src/features/reports/reportRows.js';

const A = { id: 'r1', name: 'Rig 1' };
const B = { id: 'r2', name: 'Rig 2' };
const day = '2026-12-23';
const pipes = (n, more = {}) => ({ pipe: 'casing1', name: '7"', n, has: 40, before: null, ...more });
const caps = (n, more = {}) => ({ pipe: null, key: 'end cap', name: 'End cap', unit: 'nos', n, has: 6, before: null, ...more });
const start = [
    { id: 'a', type: 'opening', date: '2026-12-01', casing1Ft: 800, casing2Ft: 200, rigId: 'r1' },
    { id: 'b', type: 'opening', date: '2026-12-01', casing1Ft: 40, casing2Ft: 0, rigId: 'r2' },
    { id: 'c', type: 'item', kind: 'purchase', key: 'end cap', name: 'End cap', unit: 'nos', qty: 6, day: '2026-12-02', cost: 150, amount: 900, rigId: 'r1' }
];
const spent = [
    { id: 'x', type: 'expense', category: 'casing_pipes', amount: 120300, paidBy: 'cash', date: '2026-12-02', rigId: 'r1', holderId: 'u1' },
    { id: 'y', type: 'expense', category: 'food', amount: 60000, paidBy: 'upi', date: '2026-12-02', rigId: 'r2', holderId: 'u1' }
];
const move = (o = {}) => makeMove({ from: A, to: B, lines: [pipes(10), caps(2, { before: 0 })], value: 40300, day, me: { id: 'u9', name: 'Office' }, ...o });
const bal = (list, rigId) => stockSummary({ entries: list, rigId }).casing1.balance;

describe('makeMove', () => {
    it('takes from one rig and gives to the other', () => {
        const all = [...start, ...move().stock];
        expect([bal(all, 'r1'), bal(all, 'r2'), bal(all, null)]).toEqual([600, 240, 840]);
        const cap = (r) => itemStock({ entries: all, rigId: r })[0].balance;
        expect([cap('r1'), cap('r2'), cap(null)]).toEqual([4, 2, 6]);
    });
    it('the value counts on each rig and adds up to nothing for the company', () => {
        const all = [...spent, ...move().cash];
        const of = (rigId) => spendSummary(all, { rigId, start: '2026-12-01', end: day });
        expect([of('r1').total, of('r2').total, of(null).total]).toEqual([80000, 100300, 180300]);
        expect([of('r1').moved, of('r2').moved, of(null).moved]).toEqual([-40300, 40300, 0]);
        expect(daySpend(all, { day, rigId: 'r2' })).toMatchObject({ total: 40300, moved: 40300, other: 0, diesel: 0, staff: 0 });
        const m = (rig) => moneyFor({ cash: all, month: '2026-12', rig });
        expect([m('r1').spent, m('r2').spent, m(null).spent]).toEqual([80000, 100300, 180300]);
        expect(m(null).groups.some((g) => g.key === 'moved')).toBe(false);
        expect(m('r2').groups.find((g) => g.key === 'moved')).toMatchObject({ label: 'Stock from other rigs', amount: 40300 });
    });
    it('touches nobody\'s cash and makes nobody a cash holder', () => {
        const all = [...spent, ...move().cash];
        expect(holders(all, []).map((h) => h.id)).toEqual(['u1']);
        expect(cashBook(all, [], 'u9')).toMatchObject({ balance: 0, lines: [] });
        expect(cashBook(all, [], 'u1').balance).toBe(-120300);
    });
    it('names the other rig, by its name now', () => {
        const c = move().cash;
        expect(c.map((e) => moveTitle(e))).toEqual(['To Rig 2', 'From Rig 1']);
        expect(moveTitle(c[0], () => 'TN 45 AB 1210')).toBe('To TN 45 AB 1210');
        expect(move().stock.filter(isMove).map((e) => moveTitle(e))).toEqual(['To Rig 2', 'From Rig 1', 'To Rig 2', 'From Rig 1']);
    });
    it('a rig never counted starts with what it had', () => {
        const m = makeMove({ from: A, to: { id: 'r3', name: 'Rig 3' }, day, lines: [pipes(10, { before: 3 }), { pipe: 'casing2', name: '10"', n: 0, has: 0, before: 2 }] });
        const s = stockSummary({ entries: [...start, ...m.stock], rigId: 'r3' });
        expect([s.casing1.balance, s.casing2.balance, m.opening.length]).toEqual([260, 40, 1]);
        expect(withoutMove([...start, ...m.stock], m.moveId, m.opening)).toEqual(start);
        expect(withoutMove([...start, ...m.stock], m.moveId)).toHaveLength(4);
    });
    it('without a value only the stock moves', () => expect(move({ value: '' }).cash).toEqual([]));
    it('refuses what cannot be', () => {
        for (const o of [{ lines: [pipes(41)] }, { lines: [pipes(0)] }, { lines: [pipes(1.5)] }, { to: A }, { value: -5 }, { value: 99999999 }, { to: null }]) expect(move(o).error, JSON.stringify(o)).toBeTruthy();
    });
    it('a missing moveId never deletes other entries', () => expect(withoutMove(start, undefined)).toEqual(start));
    it('ids are all different', () => { const m = move(); const ids = [...m.stock, ...m.cash].map((e) => e.id); expect(new Set(ids).size).toBe(ids.length); });
});

describe('reports', () => {
    const r = { from: '2026-12-01', to: '2026-12-31' };
    it('expenses of one rig hold the move, of all rigs not', () => {
        const cash = [...spent, ...move().cash];
        const one = expensesReport({ cash, rig: 'r2' }, r);
        expect(one.foot.at(-1)).toBe(100300);
        expect(one.rows.some((x) => x[1] === 'Moved stock' && /From Rig 1/.test(x[2]))).toBe(true);
        expect(expensesReport({ cash }, r)).toMatchObject({ count: 2 });
    });
    it('pipe report: a move is not a purchase', () => {
        const p = pipeReport({ entries: [...start, ...move().stock], month: '2026-12', rigId: 'r2' });
        expect([p.bought.pipes, p.size.casing1.moved, p.size.casing1.left]).toEqual([0, 10, 12]);
    });
    it('last price of an item', () => expect([lastItemCost(start, 'end cap'), lastItemCost(start, 'ms pipe')]).toEqual([150, 0]));
});

describe('diesel of all rigs', () => {
    const cash = [
        { type: 'diesel', litres: 100, amount: 9400, date: day, rigId: 'r1', vehicleId: 'v1' },
        { type: 'diesel', litres: 50, amount: 4700, date: day, rigId: 'r1', vehicleId: 'v2' },
        { type: 'diesel', litres: 300, amount: 0, payLater: true, dueAmount: 28200, date: day, rigId: 'r2', vehicleId: 'gone' },
        { type: 'diesel', litres: 10, amount: 940, date: day, rigId: null },
        { type: 'diesel', litres: 99, amount: 1, date: '2026-11-30', rigId: 'r1' }
    ];
    const bills = [{ rigId: 'r1', billDate: day, snapshot: { docType: 'INVOICE', totalDepth: 500 } }];
    it('most litres first, and the rows add up to the total', () => {
        const rows = dieselByRig(cash, bills, { month: '2026-12', rigIds: ['r1', 'r2', 'r3'] });
        expect(rows.map((x) => [x.id, x.litres, x.amount])).toEqual([['r2', 300, 28200], ['r1', 150, 14100], [null, 10, 940]]);
        expect(rows[1].perFt).toBe(0.3);
        const t = dieselMonth(cash, bills, { month: '2026-12' });
        expect(rows.reduce((s, x) => s + x.litres, 0)).toBe(t.litres);
        expect(rows.reduce((s, x) => s + x.amount, 0)).toBe(t.amount);
    });
    it('each vehicle; one that is gone = not marked', () => {
        expect(dieselByVehicle(cash.slice(0, 3), ['v1', 'v2'])).toEqual([{ vehicleId: '', litres: 300, amount: 28200 }, { vehicleId: 'v1', litres: 100, amount: 9400 }, { vehicleId: 'v2', litres: 50, amount: 4700 }]);
    });
});
