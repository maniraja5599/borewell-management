// "Buy the same again" on Add purchase (owner's pick A, 1 Jan 2027).
import { describe, expect, it } from 'vitest';
import { buyAgain } from '../src/features/stock/buyAgain.js';

const pipe = (date, more) => ({ type: 'purchase', date, createdAt: `${date}T10:00:00Z`, casing1Pipes: 0, casing2Pipes: 0, ...more });
const names = { casing1: '7"', casing2: '10"', pvc5: '5"' };

describe('buyAgain', () => {
    it('newest first, each thing of a shop once, three at most', () => {
        const stock = [pipe('2026-12-01', { casing1Pipes: 50, cost1: 900, dealer: 'Sri Pipes' }), pipe('2026-12-20', { casing1Pipes: 40, cost1: 950, dealer: ' sri  pipes ' }), pipe('2026-12-10', { casing2Pipes: 5, cost2: 2000, dealer: 'Sri Pipes' })];
        const tools = [{ id: 'b1', tool: 'bit', brand: 'KB', price: 18000, from: 'Salem Bits', purchasedOn: '2026-12-15' }];
        const cash = [{ type: 'diesel', date: '2026-12-30', litres: 100, rate: 91, bunk: 'HP' }];
        const r = buyAgain({ stock, tools, cash, names });
        expect(r.map((x) => x.text)).toEqual(['Diesel, 100 L', '7" pipe, 40 pipes', expect.stringMatching(/, KB$/)]);
        expect(r[1]).toMatchObject({ tab: 'pipes', size: 'casing1', dealer: 'sri pipes', sub: 'sri pipes, ₹950 each', draft: { size: 'casing1', count: 40, cost: '950' } });
        expect(r.every((x) => !('key' in x) && !('day' in x))).toBe(true);
        expect(buyAgain({ stock, tools, cash, names, limit: 9 })).toHaveLength(4);
    });
    it('the same thing of two shops: both', () => {
        const stock = [pipe('2026-12-01', { casing1Pipes: 50, cost1: 900, dealer: 'A' }), pipe('2026-12-02', { casing1Pipes: 50, cost1: 880, dealer: 'B' })];
        expect(buyAgain({ stock, names }).map((x) => x.dealer)).toEqual(['B', 'A']);
    });
    it('one purchase with 7" and 10" pipes gives two rows', () => {
        expect(buyAgain({ stock: [pipe('2026-12-01', { casing1Pipes: 50, casing2Pipes: 1 })], names }).map((x) => x.text).sort()).toEqual(['10" pipe, 1 pipe', '7" pipe, 50 pipes']);
    });
    it('only what was bought: no counts, moves, tools put in by hand, diesel of the vehicle page, deleted ones, broken rows', () => {
        const stock = [null, { type: 'opening', date: '2026-12-01', casing1Pipes: 20 }, pipe('2026-12-03', { casing1Pipes: 9, deleted: true }), { type: 'item', kind: 'opening', name: 'End cap', qty: 5, day: '2026-12-01' }, { type: 'item', kind: 'purchase', name: 'End cap', qty: 0 }];
        const tools = [null, { tool: 'bit', brand: 'KB' }, { tool: 'hammer', brand: 'M', price: 'x' }, { tool: 'bit', price: 5, deleted: true }];
        const cash = [null, { type: 'food', amount: 5 }, { type: 'diesel', litres: 0 }, { type: 'diesel', litres: 9, source: 'vehicle' }, { type: 'diesel', litres: 9, deleted: true }];
        expect(buyAgain({ stock, tools, cash, names })).toEqual([]);
        expect(buyAgain()).toEqual([]);
    });
    it('no price known: the box stays empty; kinds: only what this person may buy', () => {
        const r = buyAgain({ stock: [pipe('2026-12-01', { casing1Pipes: 5 })], cash: [{ type: 'diesel', date: '2026-12-02', litres: 10 }], names, kinds: ['pipes'] });
        expect(r).toHaveLength(1); expect(r[0].draft.cost).toBe(''); expect(r[0].sub).toBe('');
    });
    it('10,000 rows stay quick', () => {
        const stock = Array.from({ length: 10000 }, (_, i) => pipe(`2026-${String(1 + (i % 12)).padStart(2, '0')}-10`, { casing1Pipes: 1 + i, cost1: i, dealer: `Shop ${i % 300}` }));
        const t = performance.now(); expect(buyAgain({ stock, names })).toHaveLength(3); expect(performance.now() - t).toBeLessThan(1500);
    });
    it('several rigs: what this rig bought; another rig only while this one bought nothing', () => {
        const stock = [pipe('2026-12-01', { casing1Pipes: 50, rigId: 'r1' }), pipe('2026-12-09', { casing1Pipes: 9, rigId: 'r2' })];
        expect(buyAgain({ stock, names, rigId: 'r1' }).map((x) => x.text)).toEqual(['7" pipe, 50 pipes']);
        expect(buyAgain({ stock, names, rigId: 'r3' }).map((x) => x.text)).toEqual(['7" pipe, 9 pipes']);
        expect(buyAgain({ stock, names }).map((x) => x.text)).toEqual(['7" pipe, 9 pipes']);
    });
});
