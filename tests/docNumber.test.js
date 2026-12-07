import { describe, it, expect } from 'vitest';
import { rigPrefix, formatDocNo, docNoRegex } from '../src/cloud/access.js';

describe('bill / quotation numbers with an optional prefix', () => {
    it('keeps a prefix, and allows none', () => {
        expect(formatDocNo('SM', 101, true)).toBe('SM-101');
        expect(formatDocNo('SM', 7, false)).toBe('SM-Q7');
        expect(formatDocNo('', 1, true)).toBe('1');
        expect(formatDocNo('', 12, false)).toBe('Q12');
    });

    it('an empty prefix stays empty; only a never-set one is AB', () => {
        expect(rigPrefix('')).toBe('');
        expect(rigPrefix(undefined)).toBe('AB');
        expect(rigPrefix('sm')).toBe('SM');
    });

    it('matches only numbers of the same format', () => {
        const bill = docNoRegex('SM', true);
        expect('SM-150'.match(bill)?.[1]).toBe('150');
        expect('SM-Q150'.match(bill)).toBeNull();
        const plain = docNoRegex('', true);
        expect('42'.match(plain)?.[1]).toBe('42');
        expect('SM-150'.match(plain)).toBeNull();
        expect('Q42'.match(docNoRegex('', false))?.[1]).toBe('42');
        expect('A.B-3'.match(docNoRegex('A.B', true))?.[1]).toBe('3');
        expect('AXB-3'.match(docNoRegex('A.B', true))).toBeNull();
    });
});
