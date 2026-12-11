import { describe, it, expect } from 'vitest';
import { topBarSteps, topBarSub } from '../src/features/bill/topBar.js';
const fmt = (n) => `₹${n}`;
describe('top bar (option B)', () => {
    it('steps', () => {
        expect(topBarSteps({}, {}).map((s) => s.done)).toEqual([false, false, false, false]);
        expect(topBarSteps({ custName: 'Vasan', custLocation: 'RS Puram' }, { totalDepth: 600, pvc7Length: 40 }).every((s) => s.done)).toBe(true);
    });
    it('sub line', () => {
        expect(topBarSub({ grandTotal: 0 }, fmt)).toBe('Type depth to start');
        expect(topBarSub({ grandTotal: 82030, advancePaidAmount: 20000, balancePayable: 62030 }, fmt)).toBe('Advance ₹20000 · Balance ₹62030');
        expect(topBarSub({ grandTotal: 500 }, fmt)).toBe('No advance yet');
    });
});
