import { describe, it, expect } from 'vitest';
import {
    initials, nameColor, lastPrices, suggestPrice, lastFrom,
    billTotal, itemsText, checkItem, makeBuy, bestValue
} from '../src/features/tools/buyMath.js';

const now = new Date('2026-12-15T10:00:00Z');
const T = (o) => ({ id: o.id || Math.random().toString(36).slice(2), tool: 'bit', size: '6.5', status: 'active', rigId: 'r1', ...o });
const tools = [
    T({ code: 'KB-1', brand: 'Mission', from: 'Balaji Traders', price: 9200, purchasedOn: '2026-12-03' }),
    T({ code: 'KB-2', brand: 'Mission', from: 'Sri Murugan', price: 9500, purchasedOn: '2026-11-18' }),
    T({ code: 'KB-0', brand: 'Mission', from: 'Balaji Traders', price: 9000, purchasedOn: '2026-10-01' }),
    T({ code: 'AT-1', brand: 'Atlas', from: 'balaji traders', price: 8700, purchasedOn: '2026-12-01', payLater: true }),
    T({ tool: 'hammer', brand: 'Atlas', from: 'Balaji Traders', price: 38000, purchasedOn: '2026-12-05', payLater: true }),
    T({ code: 'OLD', brand: 'KB', price: 7000, purchasedOn: '2025-06-01' })
];

describe('names', () => {
    it('initials and a fixed colour', () => {
        expect(initials('Balaji Traders')).toBe('BT');
        expect(initials('murugan')).toBe('MU');
        expect(initials('')).toBe('?');
        expect(nameColor('Balaji Traders')).toBe(nameColor('balaji  traders'));
    });
});

describe('prices', () => {
    it('last price per distributor, cheapest first', () => {
        expect(lastPrices(tools, { kind: 'bit', brand: 'mission' })).toEqual([
            { dealer: 'Balaji Traders', price: 9200, date: '2026-12-03' },
            { dealer: 'Sri Murugan', price: 9500, date: '2026-11-18' }
        ]);
    });
    it('suggests this distributor’s last price, else the newest anywhere, else null', () => {
        expect(suggestPrice(tools, { kind: 'bit', size: '6.5', brand: 'Mission', dealer: 'Sri Murugan' })).toBe(9500);
        expect(suggestPrice(tools, { kind: 'bit', size: '6.5', brand: 'Mission', dealer: 'Someone' })).toBe(9200);
        expect(suggestPrice(tools, { kind: 'bit', size: '6.5', brand: 'Nope', dealer: '' })).toBeNull();
    });
    it('last thing bought from a distributor', () => {
        expect(lastFrom(tools, 'Balaji Traders')).toEqual({ date: '2026-12-05', brand: 'Atlas', kind: 'hammer', price: 38000 });
        expect(lastFrom(tools, 'Nobody')).toBeNull();
    });
});

describe('the bill', () => {
    const items = [
        { tool: 'bit', size: '6.5', brand: 'Mission', code: 'kb-9', newMm: 165, price: 9200 },
        { tool: 'hammer', size: '9', brand: 'Atlas', code: '', price: 41000 }
    ];
    it('total and text', () => {
        expect(billTotal(items)).toBe(50200);
        expect(itemsText(items)).toBe('1 bit, 1 hammer');
        expect(itemsText([items[0], items[0]])).toBe('2 bits');
    });
    it('item check: Bit ID needed, no Bit ID twice (also in the bill)', () => {
        expect(checkItem({ tool: 'bit', brand: 'Mission', code: '' }, { rigId: 'r1', tools }).error).toMatch(/bit’s ID/);
        expect(checkItem({ tool: 'bit', brand: 'Mission', code: 'KB-1' }, { rigId: 'r1', tools }).error).toMatch(/already/);
        expect(checkItem({ tool: 'bit', brand: 'Mission', code: 'kb-9' }, { rigId: 'r1', tools, items: [{ tool: 'bit', code: 'KB-9' }] }).error).toMatch(/already/);
        expect(checkItem({ tool: 'bit', brand: 'Mission', code: 'kb-9' }, { rigId: 'r1', tools }).tool.code).toBe('KB-9');
    });
    it('makes one tool per item with the distributor, bill id and pay later', () => {
        const r = makeBuy({ dealer: ' Balaji  Traders ', date: '2026-12-15', items, payLater: true, rigId: 'r1' }, { tools, now });
        expect(r.tools).toHaveLength(2);
        expect(new Set(r.tools.map((t) => t.id)).size).toBe(2);
        for (const t of r.tools) expect(t).toMatchObject({ from: 'Balaji Traders', buyId: r.buyId, payLater: true, purchasedOn: '2026-12-15', rigId: 'r1', status: 'active' });
        expect(r.tools[0]).toMatchObject({ code: 'KB-9', newMm: 165, price: 9200 });
        expect(r.tools[1]).toMatchObject({ tool: 'hammer', size: '9', price: 41000 });
    });
    it('paid now has no payLater flag', () => {
        const r = makeBuy({ dealer: 'X', date: '2026-12-15', items: [items[0]], rigId: 'r1' }, { tools, now });
        expect(r.tools[0].payLater).toBeUndefined();
        expect(r.tools[0].billNo).toBeUndefined();
        expect(makeBuy({ dealer: 'X', date: '2026-12-15', items: [items[0]], rigId: 'r1', billNo: ' 12/A ', buyId: 'buy_1' }, { tools, now }).tools[0]).toMatchObject({ billNo: '12/A', buyId: 'buy_1' });
    });
    it('errors: nothing added, pay later without a distributor, future date, bad item', () => {
        expect(makeBuy({ dealer: 'X', items: [], rigId: 'r1' }, { now }).error).toMatch(/Add a bit/);
        expect(makeBuy({ dealer: '', items, payLater: true, rigId: 'r1' }, { now }).error).toMatch(/who you bought/);
        expect(makeBuy({ dealer: 'X', date: '2026-12-16', items, rigId: 'r1' }, { now }).error).toMatch(/future/);
        expect(makeBuy({ dealer: 'X', items: [{ tool: 'bit', code: 'KB-1', brand: 'M' }], rigId: 'r1' }, { tools, now }).error).toMatch(/already/);
    });
});

describe('best value', () => {
    it('adds the cheapest distributor for each brand', () => {
        const rows = bestValue([{ brand: 'Mission', n: 2, avgFt: 2850, perFt: 3.2 }, { brand: 'KB', n: 1, avgFt: 1900, perFt: 3.7 }], tools, 'bit', '6.5');
        expect(rows[0].cheapest).toBe('Balaji Traders');
        expect(rows[1].cheapest).toBeNull();
    });
});

describe('delete with the expense (owner Q5)', () => {
    it('finds the Paid-now bill entry (not a due payment) and takes only this price off', async () => {
        const { linkedExpense, takeOffExpense } = await import('../src/features/tools/buyMath.js');
        const cash = [{ id: 'p', buyId: 'b1', dealerPay: true, amount: 500 }, { id: 'e', buyId: 'b1', amount: 18400 }];
        expect(linkedExpense(cash, { buyId: 'b1' }).id).toBe('e');
        expect(linkedExpense(cash, { buyId: 'b2' })).toBeNull();
        expect(linkedExpense(cash, {})).toBeNull();
        expect(takeOffExpense(cash[1], 9200, now).entry.amount).toBe(9200);
        expect(takeOffExpense({ amount: 9200 }, 9200, now)).toEqual({ remove: true });
    });
});
