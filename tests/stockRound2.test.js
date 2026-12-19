// Stock round 2 (owner, 18 Dec 2026): pipe report, other items stock, diesel fills.
import { describe, it, expect } from 'vitest';
import { pipeReport, lastMonths } from '../src/features/stock/stockHubMath.js';
import { makeStockEntry, stockSummary } from '../src/features/stock/stockMath.js';
import { itemStock, lowItems, makeItemEntry, isWork, qtyText } from '../src/features/stock/otherStockMath.js';
import { monthFills } from '../src/features/stock/dieselPage.js';

const bill = (date, p7, p10, extra = {}, snap = {}) => ({ billDate: date, snapshot: { docType: 'INVOICE', pvc7Length: p7, pvc10Length: p10, ...snap }, ...extra });

describe('pipe report (monthly)', () => {
    const entries = [
        makeStockEntry({ type: 'opening', date: '2026-11-01', casing1Pipes: 40, casing2Pipes: 10 }).entry,
        makeStockEntry({ type: 'purchase', date: '2026-12-03', casing1Pipes: 40, cost1: 1820 }).entry,
        makeStockEntry({ type: 'purchase', date: '2026-12-10', casing2Pipes: 10, cost2: 1970 }).entry,
        makeStockEntry({ type: 'purchase', date: '2026-11-20', casing1Pipes: 5, cost1: 1800 }).entry
    ];
    const bills = [
        bill('2026-12-04', 200, 40), bill('2026-12-08', 400, 0), bill('2026-12-09', 0, 0),
        bill('2026-12-11', 100, 0, {}, { docType: 'QUOTATION' }), bill('2026-12-12', 100, 0, {}, { pvc7Mode: 'drill' }),
        bill('2026-11-25', 60, 0)
    ];
    it('bought, used on bills, per bore and left now — by size', () => {
        const r = pipeReport({ entries, bills, month: '2026-12' });
        expect(r.bought).toEqual({ pipes: 50, amount: 40 * 1820 + 10 * 1970 });
        expect(r.size.casing1).toMatchObject({ bought: 40, used: 30, amount: 72800 });
        expect(r.size.casing2).toMatchObject({ bought: 10, used: 2, amount: 19700 });
        // quotation, drilling-only and no-pipe bills are not bores with pipe
        expect(r.used).toEqual({ pipes: 32, bores: 2 });
        expect(r.perBore).toBe(16);
        // left now: (40+40+5)×20 − (200+400+60) = 1040 ft = 52 pipes; 10″ (10+10)×20 − 40 = 360 ft = 18
        expect(r.size.casing1.left).toBe(52);
        expect(r.left.pipes).toBe(70);
    });
    it('a month with nothing', () => {
        const r = pipeReport({ entries, bills, month: '2026-09' });
        expect(r.bought.pipes).toBe(0);
        expect(r.used.bores).toBe(0);
        expect(r.perBore).toBeNull();
    });
    it('not counting yet: left is null', () => {
        expect(pipeReport({ entries: [], bills, month: '2026-12' }).left.pipes).toBeNull();
    });
    it('rig filter', () => {
        const e = [{ ...entries[1], rigId: 'r2' }];
        expect(pipeReport({ entries: e, bills: [], month: '2026-12', rigId: 'r1' }).bought.pipes).toBe(0);
        expect(pipeReport({ entries: e, bills: [], month: '2026-12', rigId: 'r2' }).bought.pipes).toBe(40);
    });
    it('last months across the year end', () => {
        expect(lastMonths('2027-01-15', 4)).toEqual(['2027-01', '2026-12', '2026-11', '2026-10']);
    });
});

describe('other items stock', () => {
    const op = makeItemEntry({ kind: 'opening', name: 'End cap', unit: 'nos', qty: 10, day: '2026-12-01', rigId: 'r1' }).entry;
    const buy = makeItemEntry({ kind: 'purchase', name: 'end cap ', unit: 'nos', qty: 6, day: '2026-12-05', rigId: 'r1' }).entry;
    const ms = makeItemEntry({ kind: 'opening', name: 'MS pipe', unit: 'ft', qty: 40, day: '2026-12-01', rigId: 'r1' }).entry;
    const items = (list) => ({ snapshot: { extraItems: list } });
    const b = (day, list, extra = {}) => ({ billDate: day, rigId: 'r1', ...items(list), snapshot: { docType: 'INVOICE', extraItems: list }, ...extra });
    const bills = [
        b('2026-12-06', [{ name: 'End Cap', qty: 2, rate: 300 }, { name: 'MS pipe', qty: 12, rate: 500 }]),
        b('2026-12-07', [{ name: 'End cap', qty: '', rate: 300 }]), // no qty: 1
        b('2026-11-30', [{ name: 'End cap', qty: 5, rate: 300 }]), // before counting started
        b('2026-12-08', [{ name: 'End cap', qty: 3, rate: 0 }]), // no amount: dropped from the bill
        { billDate: '2026-12-08', rigId: 'r1', snapshot: { docType: 'QUOTATION', extraItems: [{ name: 'End cap', qty: 4, rate: 300 }] } }
    ];
    it('balance = start + bought − final bills since the start', () => {
        const list = itemStock({ entries: [op, buy, ms], bills, month: '2026-12' });
        const cap = list.find((x) => x.key === 'end cap');
        expect(cap).toMatchObject({ in: 16, used: 3, balance: 13, usedMonth: 3, since: '2026-12-01' });
        expect(list.find((x) => x.key === 'ms pipe')).toMatchObject({ unit: 'ft', balance: 28 });
    });
    it('pipe maths and old app versions never see item entries (no `date`)', () => {
        expect(op.date).toBeUndefined();
        expect(stockSummary({ entries: [op, buy] }).tracking).toBe(false);
    });
    it('low and short', () => {
        const list = itemStock({ entries: [op, buy, ms], bills, month: '2026-12' });
        expect(lowItems(list, { 'ms pipe': 30 }).map((x) => x.key)).toEqual(['ms pipe']);
        expect(lowItems(list, {})).toEqual([]);
        const short = itemStock({ entries: [makeItemEntry({ kind: 'opening', name: 'Cap', qty: 0, day: '2026-12-01' }).entry], bills: [b('2026-12-02', [{ name: 'Cap', qty: 2, rate: 10 }])] });
        expect(lowItems(short).length).toBe(1);
    });
    it('work is never counted; checks', () => {
        expect(isWork('Collar')).toBe(true);
        expect(isWork('Welding')).toBe(true);
        expect(isWork('Motor fitting')).toBe(true);
        expect(isWork('End cap')).toBe(false);
        expect(makeItemEntry({ kind: 'purchase', name: 'Welding', qty: 2, day: '2026-12-01' }).error).toMatch(/work/);
        expect(makeItemEntry({ kind: 'purchase', name: 'Cap', qty: 0, day: '2026-12-01' }).error).toMatch(/bought/);
        expect(makeItemEntry({ kind: 'purchase', name: 'Cap', qty: -1, day: '2026-12-01' }).error).toMatch(/minus/);
        expect(makeItemEntry({ kind: 'adjust', name: 'Cap', qty: -2, day: '2026-12-01' }).entry.qty).toBe(-2);
        expect(makeItemEntry({ kind: 'purchase', name: 'Cap', qty: '', day: '2026-12-01' }).error).toMatch(/how many/i);
        expect(qtyText(6.5, 'ft')).toBe('6.5 ft');
        expect(qtyText(12, 'nos')).toBe('12');
    });
});

describe('diesel page fills', () => {
    it('this month, this rig, newest first, no deleted', () => {
        const cash = [
            { type: 'diesel', date: '2026-12-05', litres: 440, rigId: 'r1' },
            { type: 'diesel', date: '2026-12-16', litres: 1000, rigId: 'r1' },
            { type: 'diesel', date: '2026-12-10', litres: 100, rigId: 'r2' },
            { type: 'diesel', date: '2026-11-30', litres: 50, rigId: 'r1' },
            { type: 'diesel', date: '2026-12-11', litres: 9, rigId: 'r1', deleted: true },
            { type: 'expense', date: '2026-12-11', amount: 9, rigId: 'r1' }
        ];
        expect(monthFills(cash, { month: '2026-12', rigId: 'r1' }).map((e) => e.litres)).toEqual([1000, 440]);
        expect(monthFills(cash, { month: '2026-12' }).length).toBe(3);
    });
});

describe('Other items purchase cost (19 Dec 2026)', () => {
    it('a purchase keeps the cost per piece and the amount; opening / count change never do', () => {
        const buy = makeItemEntry({ kind: 'purchase', name: 'End cap', unit: 'nos', qty: 5, cost: '300', day: '2026-12-19' }).entry;
        expect(buy.cost).toBe(300);
        expect(buy.amount).toBe(1500);
        const op = makeItemEntry({ kind: 'opening', name: 'End cap', unit: 'nos', qty: 10, cost: 300, day: '2026-12-19' }).entry;
        expect(op.cost).toBeUndefined();
        expect(op.amount).toBeUndefined();
        const noCost = makeItemEntry({ kind: 'purchase', name: 'End cap', unit: 'nos', qty: 5, day: '2026-12-19' }).entry;
        expect(noCost.cost).toBeUndefined();
    });
    it('the cost does not change the count', () => {
        const op = makeItemEntry({ kind: 'opening', name: 'End cap', unit: 'nos', qty: 10, day: '2026-12-01' }).entry;
        const buy = makeItemEntry({ kind: 'purchase', name: 'End cap', unit: 'nos', qty: 5, cost: 300, day: '2026-12-05' }).entry;
        const [it] = itemStock({ entries: [op, buy], bills: [], month: '2026-12' });
        expect(it.balance).toBe(15);
    });
});
