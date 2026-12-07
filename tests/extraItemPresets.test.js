import { describe, it, expect } from 'vitest';
import { ExtraItemsMixin } from '../src/features/bill/ExtraItemsMixin.js';

const make = (savedExtras = [], history = []) => {
    const o = Object.create(ExtraItemsMixin.prototype);
    Object.assign(o, { savedExtras, history, saved: null, saveToStorage(k, v) { this.saved = v; }, renderExtraItemsUI() {}, showUndoToast(m, undo) { this.undo = undo; } });
    return o;
};
const bill = (...items) => ({ snapshot: { extraItems: items.map(([name, rate, unit = 'nos']) => ({ name, rate, unit })) } });

describe('Other items quick list', () => {
    it('most used first', () => {
        const a = make([], [bill(['End cap', 400]), bill(['Transport', 2000], ['End cap', 400]), bill(['End cap', 400])]);
        expect(a.getExtraItemPresets().map((p) => p.name)).toEqual(['End cap', 'Transport']);
    });
    it('✕ removes it, even though old bills still have it; Undo brings it back', () => {
        const a = make([{ type: 'item', label: 'Holes', unit: 'ft', amount: 75 }], [bill(['Holes', 75, 'ft']), bill(['Transport', 2000])]);
        a.hideExtraItemPreset('Holes');
        expect(a.getExtraItemPresets().map((p) => p.name)).toEqual(['Transport']);
        expect(a.saved.some((x) => x.label === 'Holes' && x.hidden)).toBe(true); // kept in savedExtras → synced
        a.undo();
        expect(a.getExtraItemPresets().map((p) => p.name)).toContain('Holes');
    });
    it('using a removed item on a saved bill puts it back on the list', () => {
        const a = make([], [bill(['Holes', 75, 'ft'])]);
        a.hideExtraItemPreset('Holes');
        a.recordExtraItemsForNextTime([{ name: 'Holes', qty: 10, unit: 'ft', rate: 80 }]);
        const p = a.getExtraItemPresets().find((x) => x.name === 'Holes');
        expect(p).toBeTruthy();
        expect(p.rate).toBe(80);
    });
});
