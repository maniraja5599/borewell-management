import { describe, it, expect } from 'vitest';
import { usesFive, fiveStock, fiveIsLow, lowFive, lastFiveCost, makeFiveEntry, pipesOf, KEY5, isFive } from '../src/features/stock/pipe5.js';
import { makeItemEntry } from '../src/features/stock/otherStockMath.js';
import { pipeReport } from '../src/features/stock/stockHubMath.js';
import { makeStockEntry } from '../src/features/stock/stockMath.js';
import { makeMove, linesText } from '../src/features/stock/moveMath.js';
import { purchaseBills, billText } from '../src/features/dealers/dealerMath.js';
import { stepDepth, rateStep, PVC5_NAME, SMALL_DIA } from '../src/core/boreSize.js';

const bill = (day, ft, extra = {}, doc = 'INVOICE') => ({ billDate: day, snapshot: { docType: doc, pvc5Length: ft, extraItems: ft ? [{ id: 'pvc5', name: PVC5_NAME, qty: ft, unit: 'ft', rate: 300 }] : [] }, ...extra });
const open = (o = {}) => makeFiveEntry({ kind: 'opening', pipes: 60, day: '2026-12-01', ...o }).entry;
const buy = (o = {}) => makeFiveEntry({ kind: 'purchase', pipes: 10, costPipe: 1850, day: '2026-12-05', dealer: 'Sakthi Pipes', ...o }).entry;

describe('5" pipe of 4.75" bores', () => {
    it('the row shows only for 4.75" businesses', () => {
        const names = ['7" Casing Pipe', '10" Casing Pipe'];
        expect(usesFive({ names })).toBe(false);
        expect(usesFive({ names, profiles: [{ dia: SMALL_DIA }] })).toBe(true);
        expect(usesFive({ names, entries: [open()] })).toBe(true);
        expect(usesFive({ names, bills: [bill('2026-12-02', 40)] })).toBe(true);
        expect(usesFive({ names: ['7"', '5" Casing Pipe'], profiles: [{ dia: SMALL_DIA }], entries: [open()] })).toBe(false);
        expect(usesFive({ names, profiles: null, bills: [null, {}] })).toBe(false);
    });
    it('opening + bought − final bills, from the day it was counted', () => {
        const s = fiveStock({ entries: [open(), buy()], bills: [bill('2026-12-06', 40), bill('2026-12-06', 20, {}, 'QUOTATION'), bill('2026-11-30', 200)] });
        expect(s).toMatchObject({ tracking: true, since: '2026-12-01', in: 1400, used: 40, balance: 1360 });
        expect(fiveStock({ bills: [bill('2026-12-06', 40)] }).tracking).toBe(false);
    });
    it('a count made in Other items before, in feet, is the same stock', () => {
        const old = makeItemEntry({ kind: 'opening', name: PVC5_NAME, unit: 'ft', qty: 500, day: '2026-12-01' }).entry;
        const oldBuy = makeItemEntry({ kind: 'purchase', name: PVC5_NAME, unit: 'ft', qty: 100, cost: 90, day: '2026-12-02' }).entry;
        expect(fiveStock({ entries: [old, oldBuy] }).balance).toBe(600);
        expect(pipesOf(old)).toBe(25);
        expect(lastFiveCost([old, oldBuy])).toBe(1800);
        expect(isFive(old) && old.key === KEY5).toBe(true);
    });
    it('rigs stay apart', () => {
        const e = [open({ rigId: 'a' }), open({ rigId: 'b', pipes: 5 })];
        expect(fiveStock({ entries: e, bills: [bill('2026-12-06', 40, { rigId: 'b' })], rigId: 'b' }).balance).toBe(60);
    });
    it('a purchase keeps the exact amount and price per pipe', () => {
        expect(buy()).toMatchObject({ qty: 200, unit: 'ft', pipes: 10, costPipe: 1850, cost: 92.5, amount: 18500 });
        expect(lastFiveCost([buy()])).toBe(1850);
        expect(makeFiveEntry({ kind: 'purchase', pipes: 2, day: '2026-12-05' }).error).toMatch(/cost per pipe/);
        expect(makeFiveEntry({ kind: 'opening', pipes: '', day: '2026-12-05' }).error).toBe('Enter how many pipes.');
        expect(makeFiveEntry({ kind: 'opening', pipes: 6000, day: '2026-12-05' }).error).toMatch(/5,000/);
        expect(open({ pipes: 0 }).qty).toBe(0);
    });
    it('low: 100 ft till the owner sets it; 0 = never, but short always tells', () => {
        expect(lowFive({})).toBe(100);
        expect(lowFive({ [KEY5]: 0 })).toBe(0);
        const s = (balance) => ({ tracking: true, in: 200, used: 0, balance });
        expect(fiveIsLow(s(100), 100)).toMatchObject({ key: 'pvc5', negative: false });
        expect(fiveIsLow(s(120), 100)).toBeNull();
        expect(fiveIsLow(s(20), 0)).toBeNull();
        expect(fiveIsLow(s(-20), 0).negative).toBe(true);
        expect(fiveIsLow({ tracking: true, in: 0, used: 0, balance: 0 }, 100)).toBeNull();
    });
    it('pipe report counts it only when asked', () => {
        const entries = [open(), buy(), makeStockEntry({ type: 'opening', date: '2026-12-01', casing1Pipes: 10 }).entry];
        const bills = [bill('2026-12-06', 40)];
        const r = pipeReport({ entries, bills, month: '2026-12', five: true });
        expect(r.size.pvc5).toMatchObject({ bought: 10, amount: 18500, used: 2, left: 68 });
        expect(r.bought).toEqual({ pipes: 10, amount: 18500 });
        expect(r.used).toEqual({ pipes: 2, bores: 1 });
        expect(r.left.pipes).toBe(78);
        const off = pipeReport({ entries, bills, month: '2026-12' });
        expect(off.size.pvc5).toBeUndefined();
        expect(off.left.pipes).toBe(10);
        const only5 = pipeReport({ entries: [open()], month: '2026-12', five: true });
        expect([only5.tracking, only5.left.pipes, only5.size.casing1.left]).toEqual([true, 60, null]);
    });
    it('goes to another rig as whole pipes', () => {
        const line = { key: KEY5, name: PVC5_NAME, unit: 'ft', pipes: 10, n: 200, has: 1200, before: 0 };
        const m = makeMove({ from: { id: 'a', name: 'Rig 1' }, to: { id: 'b', name: 'Rig 2' }, lines: [line], value: 18500, day: '2026-12-10' });
        expect(linesText([line])).toBe('10 pipes 5"');
        expect(m.cash[0].note).toBe('10 pipes 5"');
        const all = [open({ rigId: 'a' }), ...m.stock];
        expect(fiveStock({ entries: all, rigId: 'a' }).balance).toBe(1000);
        expect(fiveStock({ entries: all, rigId: 'b' }).balance).toBe(200);
    });
    it('the dealer account says pipes, not feet', () => {
        const [b] = purchaseBills({ stock: [buy()] });
        expect(b.amount).toBe(18500);
        expect(billText(b)).toBe('10 pipes');
    });
});

describe('depth − / +', () => {
    it('4.75" starts at 200, the others as before', () => {
        expect([stepDepth(0, 50, SMALL_DIA), stepDepth(0, -50, SMALL_DIA), stepDepth(200, 50, SMALL_DIA), stepDepth(200, -50, SMALL_DIA)]).toEqual([200, 200, 250, 150]);
        expect([stepDepth(0, 50, '6.5"'), stepDepth(0, -50, '6.5"'), stepDepth(500, 50, '6.5"')]).toEqual([550, 450, 550]);
        expect(rateStep(SMALL_DIA)).toBe(5);
    });
});
