import { describe, it, expect } from 'vitest';
import { cleanRates, makeHireRig, rateError, rigCost, ownPipes, withCosts, billProfit, hireBooks, toPay, agentMonth, RIG_MODE } from '../src/features/hire/hireMath.js';
import { stockSummary, stockUsage } from '../src/features/stock/stockMath.js';
import { pipeReport, feetDrilled } from '../src/features/stock/stockHubMath.js';
import { billQty } from '../src/features/stock/otherStockMath.js';
import { KEY5 } from '../src/features/stock/pipe5.js';
import { billFeet } from '../src/features/tools/toolLife.js';
import { moneyFor } from '../src/features/money/moneyMath.js';
import { todayFor, workFor } from '../src/features/home/homeMath.js';
import { isCashPayment } from '../src/features/cash/cashMath.js';
import { takesWork } from '../src/features/work/workPage.js';
import { nextOperator, toolUsage, toolPoints, lastClosing, closingBefore, lastWorkBefore, avgSpeed } from '../src/features/work/workMath.js';
import { compressorHours } from '../src/features/units/compressorPage.js';

const RATES = { kind: 'flat', perFt: 80, bata: 2000, casing1: 350, casing2: 600, pvc5: 250 };
const HIRE = { id: 'hire_a', name: 'Sri Vinayaga', rates: RATES, pipe: { casing1: 'mine', casing2: 'mine', pvc5: 'mine' }, pipeRate: { casing1: 5000 }, pipeFt: 20 };
const SNAP = { docType: 'INVOICE', grandTotal: 67000, totalDepth: 500, pvc7Length: 40, drillingType: 'new' };
const bill = (id, o = {}, hire = HIRE, snap = {}) => { const s = { ...SNAP, ...snap }; return { id, billNo: id, custName: 'Kumar', custLocation: 'Rasipuram', billDate: '2026-12-23', createdAt: `2026-12-23T0${id.length}:00:00Z`, snapshot: s, payments: [], ...(hire ? { hire: withCosts(hire, s) } : {}), ...o }; };
const rigPipe = { ...HIRE, pipe: { ...HIRE.pipe, casing1: 'rig' } };

describe('what the rig costs', () => {
    it('the canvas: my pipe 42,000 and profit 15,000; the rig\'s pipe 56,000 and profit 11,000', () => {
        const mine = bill('1');
        expect(mine.hire).toMatchObject({ cost: 42000, pipes: 2, pipeCost: 10000 });
        expect(billProfit(mine)).toBe(15000);
        const theirs = bill('2', {}, rigPipe);
        expect(theirs.hire).toMatchObject({ cost: 56000, pipes: 0, pipeCost: 0 });
        expect(billProfit(theirs)).toBe(11000);
    });
    it('slabs, the last one goes on; many bores and re-bore pay only new feet', () => {
        const slab = { ...HIRE, rates: { kind: 'slab', slabs: [{ span: 300, rate: 80 }, { span: 100, rate: 90 }, { span: 0, rate: 100 }], bata: 1000 } };
        expect(rigCost(slab, { totalDepth: 650 }).total).toBe(300 * 80 + 100 * 90 + 250 * 100 + 1000);
        expect(rigCost(slab, { totalDepth: 450, oldBoreDepth: 350, drillingType: 'repair' }).total).toBe(50 * 90 + 50 * 100 + 1000);
        const two = rigCost(slab, { totalDepth: 700, bores: [{ totalDepth: 300 }, { totalDepth: 400 }] });
        expect(two.total).toBe(600 * 80 + 100 * 90 + 2000);
        expect(two.lines.find((l) => l.key === 'bata').n).toBe(2);
        // an old depth typed deeper than the bore: nothing new, never a minus
        expect(rigCost(HIRE, { totalDepth: 200, oldBoreDepth: 500, drillingType: 'repair' }).total).toBe(0);
    });
    it('nothing typed costs nothing, not even bata; "Drilling only" 7" is no pipe', () => {
        expect(rigCost(HIRE, {}).total).toBe(0);
        expect(rigCost(rigPipe, { totalDepth: 100, pvc7Length: 40, pvc7Mode: 'drill' }).total).toBe(10000);
        expect(ownPipes(HIRE, { pvc7Length: 40, pvc7Mode: 'drill' }).pipes).toBe(0);
    });
    it('damaged rates never break the bill', () => {
        for (const r of [null, undefined, 'x', { kind: 'slab' }, { perFt: 'abc', slabs: 'no' }]) expect(rigCost({ id: 'a', rates: r }, SNAP).total).toBe(0);
        expect(cleanRates({ perFt: '1,200', bata: -5 })).toMatchObject({ perFt: 1200, bata: 0 });
        expect(withCosts(null, SNAP)).toBe(null);
    });
    it('GST is not profit', () => expect(billProfit(bill('1', {}, HIRE, { gstEnabled: true, gstAmount: 12060, grandTotal: 79060 }))).toBe(15000));
});

describe('the rig form', () => {
    it('name and rate are a must, no two with one name', () => {
        expect(makeHireRig({ rates: RATES }).error).toMatch(/name/);
        expect(makeHireRig({ name: 'A', rates: { kind: 'flat' } }).error).toMatch(/rate/);
        expect(makeHireRig({ name: 'A', phone: '12', rates: RATES }).error).toMatch(/10-digit/);
        const { rig } = makeHireRig({ name: ' Kongu  Rigs ', phone: '98427 12345', rates: RATES, opening: '5,000' });
        expect(rig).toMatchObject({ hire: true, name: 'Kongu Rigs', phone: '9842712345', opening: { amount: 5000 } });
        expect(makeHireRig({ name: 'kongu rigs', rates: RATES }, { rigs: [rig] }).error).toMatch(/already/);
        expect(makeHireRig({ name: 'Kongu Drillers', rates: RATES }, { existing: rig, rigs: [rig] }).rig.id).toBe(rig.id);
    });
    it('slab rows are checked', () => {
        expect(rateError({ kind: 'slab', slabs: [] })).toMatch(/slab/);
        expect(rateError({ kind: 'slab', slabs: [{ span: 300, rate: 0 }, { span: 0, rate: 90 }] })).toMatch(/every slab/);
        expect(rateError({ kind: 'slab', slabs: [{ span: 0, rate: 80 }, { span: 0, rate: 90 }] })).toMatch(/feet/);
        expect(rateError({ kind: 'slab', slabs: [{ span: 300, rate: 80 }, { span: 0, rate: 90 }] })).toBe('');
    });
});

describe('accounts and money', () => {
    const b = bill('1', { payments: [{ id: 'p1', date: '2026-12-23', amount: 30000, mode: 'Cash', by: { id: 'me' } }, { id: 'p2', date: '2026-12-23', amount: 20000, mode: RIG_MODE, toRig: 'hire_a' }] });
    const paid = { id: 'c1', type: 'expense', category: 'rig_hire', amount: 10000, date: '2026-12-21', hirePay: true, hireId: 'hire_a', rigId: 'r1', paidBy: 'cash' };
    const rigs = [{ id: 'hire_a', hire: true, name: 'Sri Vinayaga', rates: RATES }, { id: 'hire_b', hire: true, name: 'Kongu', rates: RATES }];
    it('the canvas: 42,000 − 10,000 − 20,000 = 12,000 to pay', () => {
        const [x, y] = hireBooks({ rigs, bills: [b], cash: [paid] });
        expect(x).toMatchObject({ name: 'Sri Vinayaga', due: 12000, cost: 42000, paid: 30000, bores: 1 });
        expect(x.lines.map((l) => l.kind)).toHaveLength(3);
        expect(x.lines.at(-1)).toMatchObject({ kind: 'paid', after: -10000 });
        expect(y.due).toBe(0);
    });
    it('quotations, samples and deleted things do not count; an advance is not taken off another rig', () => {
        const no = [bill('2', {}, HIRE, { docType: 'QUOTATION' }), bill('3', { deleted: true }), bill('4', { isSample: true }), null];
        const books = hireBooks({ rigs, bills: [...no, b], cash: [paid, { ...paid, id: 'c2', hireId: 'hire_b', amount: 5000 }, { ...paid, id: 'c3', deleted: true }] });
        expect(books.find((x) => x.id === 'hire_b').due).toBe(-5000);
        expect(toPay(books)).toEqual({ total: 12000, rigs: 1 });
    });
    it('a rig taken off the list keeps its account, by the name on the bill', () => expect(hireBooks({ bills: [b] })[0]).toMatchObject({ name: 'Sri Vinayaga', due: 22000 }));
    it('money straight to the rig is got and spent, never our cash', () => {
        expect(isCashPayment(b.payments[1])).toBe(false);
        const m = moneyFor({ bills: [b], cash: [paid], month: '2026-12' });
        expect(m).toMatchObject({ billed: 67000, got: 50000, spent: 30000 });
        expect(m.groups).toEqual([expect.objectContaining({ key: 'hire', amount: 30000 })]);
        expect(moneyFor({ bills: [{ ...b, rigId: 'r1' }], cash: [paid], month: '2026-12', rig: 'r1' })).toMatchObject({ billed: 0, spent: 0 });
        expect(todayFor({ bills: [b], cash: [], day: '2026-12-23' })).toMatchObject({ got: 50000, spent: 20000 });
    });
    it('the agent\'s month: rig cost and pipes used, not pipes bought or money paid to rigs', () => {
        const cash = [paid, { type: 'expense', category: 'casing_pipes', amount: 50000, date: '2026-12-02' }, { type: 'expense', category: 'food', amount: 700, date: '2026-12-02' }];
        const x = agentMonth({ bills: [b, bill('5', {}, null)], cash, month: '2026-12' });
        expect(x).toMatchObject({ billed: 134000, rig: 42000, pipes: 10000, other: 700, bores: 2, profit: 134000 - 42000 - 10000 - 700 });
        expect(x.noRig.map((n) => n.id)).toEqual(['5']);
    });
});

describe('our own rig things leave a hired bore alone', () => {
    const entries = [{ type: 'opening', date: '2026-12-01', casing1Ft: 400, casing2Ft: 100 }];
    const two = [bill('1'), bill('22', {}, rigPipe)];
    it('only my pipe comes from my stock', () => {
        expect(stockSummary({ entries, bills: two }).casing1).toMatchObject({ used: 40, balance: 360 });
        expect(stockUsage({ bills: two })).toHaveLength(1);
        expect(pipeReport({ entries, bills: two, month: '2026-12' }).used).toEqual({ pipes: 2, bores: 1 });
        const five = { extraItems: [{ id: 'pvc5', name: '5" Casing Pipe', qty: 40, rate: 300 }] };
        expect(billQty(bill('1', {}, HIRE, five), KEY5)).toBe(40);
        expect(billQty(bill('1', {}, { ...HIRE, pipe: { pvc5: 'rig' } }, five), KEY5)).toBe(0);
    });
    it('no feet on bits, diesel or work details', () => {
        expect(billFeet(two[0])).toBe(0);
        expect(feetDrilled(two, { month: '2026-12' })).toBe(0);
        expect(takesWork(two[0])).toBe(false);
        const own = bill('3', {}, null);
        expect(takesWork(own)).toBe(true);
        expect(workFor({ bills: [...two, own], cash: [{ type: 'diesel', amount: 5000, date: '2026-12-03' }], month: '2026-12' })).toMatchObject({ feet: 1500, dieselPerFt: 10 });
    });
});

describe('operators take turns', () => {
    const list = (s) => [...s].map((op, i) => ({ id: `b${i}`, rigId: 'r', billDate: `2026-12-${String(i + 1).padStart(2, '0')}`, work: { operatorId: op } }));
    const next = (s, ids = ['A', 'B']) => nextOperator(list(s), { id: 'x', rigId: 'r', billDate: '2026-12-30' }, ids);
    it('the other one, also after the same one drilled twice', () => {
        expect(next('A')).toBe('B');
        expect(next('ABAB')).toBe('A');
        expect(next('ABB')).toBe('A');
        expect(next('AAA')).toBe('B');
    });
    it('three in a round go round', () => {
        expect(next('ABCABC', ['A', 'B', 'C'])).toBe('A');
        expect(next('ABCAB', ['A', 'B', 'C'])).toBe('C');
    });
    it('one who left is not chosen; one alone stays; the first bore takes the first', () => {
        expect(next('ABAB', ['B', 'C'])).toBe('C');
        expect(next('AB', ['B'])).toBe('B');
        expect(next('', ['A', 'B'])).toBe('A');
        expect(next('', [])).toBe(null);
    });
    it('another rig\'s bores do not matter', () => expect(nextOperator([...list('A'), { id: 'z', rigId: 'q', billDate: '2026-12-20', work: { operatorId: 'B' } }], { id: 'x', rigId: 'r', billDate: '2026-12-30' }, ['A', 'B'])).toBe('B'));
});

describe('a bill given to a hired rig later keeps its work details, but they count nowhere', () => {
    const own = (id, hire) => ({ id, billNo: id, rigId: 'r', billDate: '2026-12-20', ...(hire ? { hire: { id: 'h' } } : {}), snapshot: { docType: 'INVOICE', totalDepth: 500 }, work: { operatorId: 'A', bits: [{ toolId: 'bit', mm: 160 }], hammerId: 'ham', compStart: 890, compEnd: 900 } });
    const next = { id: 'z', rigId: 'r', billDate: '2026-12-21' };
    it('bit, hammer, hour meter and speed', () => {
        const b = [own('1', true)];
        expect(toolUsage(b)).toEqual({});
        expect(toolPoints(b)).toEqual({});
        expect(lastClosing(b, 'r')).toBe(null);
        expect(closingBefore(b, next)).toBe(null);
        expect(lastWorkBefore(b, next)).toBe(null);
        expect(avgSpeed([own('1', true), own('2', true)])).toBe(null);
        expect(compressorHours(b, { rigId: 'r' }, '2026-12').bores).toBe(0);
        expect(nextOperator(b, next, ['A', 'B'])).toBe('A'); // his turn was not used up
    });
    it('our own rig still counts', () => {
        const b = [own('1')];
        expect(toolUsage(b).bit.feet).toBe(500);
        expect(lastClosing(b, 'r')).toBe(900);
        expect(compressorHours(b, { rigId: 'r' }, '2026-12').month).toBe(10);
        expect(nextOperator(b, next, ['A', 'B'])).toBe('B');
    });
});
