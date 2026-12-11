import { describe, it, expect } from 'vitest';
import { topBarSub } from '../src/features/bill/topBar.js';
const fmt = (n) => `₹${n}`;
describe('top bar (option B2)', () => {
    it('sub line', () => {
        expect(topBarSub({ grandTotal: 0 }, fmt)).toBe('Type depth to start');
        expect(topBarSub({ grandTotal: 82030, advancePaidAmount: 20000, balancePayable: 62030 }, fmt)).toBe('Advance ₹20000 · Balance ₹62030');
        expect(topBarSub({ grandTotal: 500 }, fmt)).toBe('No advance yet');
    });
});
