import { describe, it, expect } from 'vitest';
import {
    initials, nameColor, dealerNames, lastPrices, suggestPrice, lastFrom, dueOf, dealerYear,
    billTotal, itemsText, checkItem, makeBuy, bestValue, dealerPhone, setDealerPhone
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
    it('distributors: newest first, one per name (any case), owner list included', () => {
        const n = dealerNames({ tools, saved: [{ name: 'New Shop', phone: '9' }] });
        expect(n).toEqual(['Balaji Traders', 'Sri Murugan', 'New Shop']);
    });
    it('pipe shops only when asked for', () => {
        expect(dealerNames({ tools: [], stock: [{ type: 'purchase', note: 'Pipe Mart', date: '2026-12-10' }] })).toEqual(['Pipe Mart']);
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

describe('due and year', () => {
    const cash = [{ type: 'expense', amount: 10000, dealer: 'Balaji Traders', dealerPay: true }, { type: 'expense', amount: 9200, dealer: 'Balaji Traders' }];
    it('due = pay-later items − dues paid (paid-now bills do not count)', () => {
        expect(dueOf('Balaji Traders', { tools, cash })).toBe(8700 + 38000 - 10000);
        expect(dueOf('Sri Murugan', { tools, cash })).toBe(0);
        expect(dueOf('Balaji Traders', { tools, cash: [{ amount: 999999, dealer: 'Balaji Traders', dealerPay: true }] })).toBe(0);
    });
    it('this year', () => {
        const y = dealerYear('Balaji Traders', { tools, cash, year: '2026' });
        expect(y).toMatchObject({ bits: 3, hammers: 1, total: 9200 + 9000 + 8700 + 38000, due: 36700 });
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

describe('distributor phone (on their tools, so managers can save it)', () => {
    it('saves on every tool from that distributor; reads it back; any case', () => {
        const r = setDealerPhone(tools, 'balaji traders', '98765 43210', now);
        expect(r.tools.filter((t) => t.fromPhone === '9876543210')).toHaveLength(4);
        expect(r.tools.find((t) => t.code === 'KB-2').fromPhone).toBeUndefined();
        expect(dealerPhone(r.tools, 'Balaji Traders')).toBe('9876543210');
        expect(dealerPhone(tools, 'Balaji Traders')).toBe('');
    });
    it('short number refused; empty clears', () => {
        expect(setDealerPhone(tools, 'Balaji Traders', '12345').error).toMatch(/10-digit/);
        const r = setDealerPhone(setDealerPhone(tools, 'Balaji Traders', '9876543210', now).tools, 'Balaji Traders', '', now);
        expect(dealerPhone(r.tools, 'Balaji Traders')).toBe('');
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
