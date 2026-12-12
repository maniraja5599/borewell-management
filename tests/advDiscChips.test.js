import { describe, it, expect } from 'vitest';
import { chipText } from '../src/features/bill/advDiscChips.js';

describe('advance / discount chips', () => {
    it('empty shows ＋, an amount shows it', () => {
        expect(chipText('Advance', 0)).toBe('＋ Advance');
        expect(chipText('Advance', 20000)).toBe('Advance ₹20,000');
        expect(chipText('Discount', 1000)).toBe('Discount ₹1,000');
    });
});
