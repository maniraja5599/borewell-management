import { describe, it, expect } from 'vitest';
import { hintOpen, savedSince, itemToCount } from '../src/features/stock/billStockHint.js';

describe('stock hint on New Bill', () => {
    it('not on the first 2 bills', () => { expect([0, 1, 2, 9].map((n) => hintOpen({}, n))).toEqual([false, false, true, true]); });
    it('"Not now" rests it for 10 bills, twice = never', () => {
        expect(hintOpen({ no: 1, at: 5 }, 14)).toBe(false); expect(hintOpen({ no: 1, at: 5 }, 15)).toBe(true); expect(hintOpen({ no: 2, at: 5 }, 900)).toBe(false);
    });
    it('something was counted on this bill: the next question waits for a later one', () => { expect(hintOpen({ done: 4 }, 4)).toBe(false); expect(hintOpen({ done: 4 }, 5)).toBe(true); });
    it('bills saved before the count: that rig, that day or later, final only', () => {
        const b = (o) => ({ billDate: '2026-12-26', rigId: 'r1', snapshot: { docType: 'INVOICE' }, ...o });
        const list = [b({ id: 1 }), b({ id: 2, billDate: '2026-12-25' }), b({ id: 3, rigId: 'r2' }), b({ id: 4, snapshot: { docType: 'QUOTATION' } }), b({ id: 5, deleted: true })];
        expect(savedSince(list, '2026-12-26', 'r1', (x) => x.rigId).map((x) => x.id)).toEqual([1]);
        expect(savedSince(list, '2026-12-26', null, (x) => x.rigId).map((x) => x.id)).toEqual([1, 3]);
    });
    it('the first thing not counted yet: never work, never an empty row', () => {
        const rows = [{ name: 'Welding', amount: 500 }, { name: 'MS pipe' }, { name: 'End cap', qty: 1, rate: 200 }, { name: 'PVC pipe', qty: 20, rate: 50, unit: 'ft' }];
        expect(itemToCount(rows, new Set())).toEqual({ key: 'end cap', name: 'End cap', unit: 'nos' });
        expect(itemToCount(rows, new Set(['end cap']))).toEqual({ key: 'pvc pipe', name: 'PVC pipe', unit: 'ft' });
        expect(itemToCount(rows, new Set(['end cap']), ['pvc pipe'])).toBeNull();
    });
});
