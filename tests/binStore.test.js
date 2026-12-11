import { describe, it, expect } from 'vitest';
import { pruneBin, addEntries, removeItems, daysLeft, readBin, writeBin, BIN_DAYS } from '../src/features/bin/binStore.js';
const DAY = 86400000;
describe('recycle bin store', () => {
    it('adds newest first and keeps one entry per item', () => {
        let l = addEntries([], 'bill', [{ id: 'a' }], 1000);
        l = addEntries(l, 'bill', [{ id: 'b' }, { id: 'a' }], 2000);
        expect(l.map((e) => e.item.id)).toEqual(['b', 'a']);
        expect(l.find((e) => e.item.id === 'a').deletedAt).toBe(2000);
    });
    it('drops entries past 30 days', () => {
        const now = 100 * DAY;
        const l = [{ kind: 'bill', item: { id: 'old' }, deletedAt: now - BIN_DAYS * DAY - 1 }, { kind: 'bill', item: { id: 'new' }, deletedAt: now - DAY }];
        expect(pruneBin(l, now).map((e) => e.item.id)).toEqual(['new']);
        expect(daysLeft(l[1], now)).toBe(29);
    });
    it('removes by kind and id', () => {
        const l = addEntries(addEntries([], 'bill', [{ id: 'x' }]), 'customer', [{ id: 'x' }]);
        expect(removeItems(l, 'bill', ['x']).map((e) => e.kind)).toEqual(['customer']);
    });
    it('keeps the newest when the phone is full', () => {
        let calls = 0;
        const store = { v: null, setItem(k, v) { calls++; if (v.length > 200) throw new Error('full'); this.v = v; }, getItem() { return this.v; } };
        const many = addEntries([], 'bill', Array.from({ length: 20 }, (_, i) => ({ id: 'b' + i, pad: 'xxxxxxxxxx' })));
        const kept = writeBin(many, store);
        expect(kept.length).toBeLessThan(20);
        expect(readBin(store).length).toBe(kept.length);
        expect(calls).toBeGreaterThan(1);
    });
});
