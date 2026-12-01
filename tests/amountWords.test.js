import { describe, it, expect } from 'vitest';
import { numberToIndianWords, rupeesInWords } from '../src/core/amountWords.js';

describe('amount in words (Indian)', () => {
    it.each([
        [0, 'Zero'],
        [7, 'Seven'],
        [15, 'Fifteen'],
        [40, 'Forty'],
        [99, 'Ninety-Nine'],
        [100, 'One Hundred'],
        [2000, 'Two Thousand'],
        [62000, 'Sixty-Two Thousand'],
        [83500, 'Eighty-Three Thousand Five Hundred'],
        [100000, 'One Lakh'],
        [123456, 'One Lakh Twenty-Three Thousand Four Hundred Fifty-Six'],
        [1000000, 'Ten Lakh'],
        [10000000, 'One Crore'],
        [125000050, 'Twelve Crore Fifty Lakh Fifty']
    ])('%i → %s', (n, words) => {
        expect(numberToIndianWords(n)).toBe(words);
    });

    it('rounds and ignores sign', () => {
        expect(numberToIndianWords(61999.6)).toBe('Sixty-Two Thousand');
        expect(numberToIndianWords(-500)).toBe('Five Hundred');
    });

    it('wraps in Rupees … only', () => {
        expect(rupeesInWords(62000)).toBe('Rupees Sixty-Two Thousand only');
    });
});
