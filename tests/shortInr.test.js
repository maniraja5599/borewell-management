import { describe, it, expect } from 'vitest';
import { shortINR } from '../src/features/customers/CustomerLedgerMixin.js';

describe('short due amount for the customer chip', () => {
    it('stays short', () => {
        expect(shortINR(63500)).toBe('₹63,500');
        expect(shortINR(120000)).toBe('₹1.2L');
        expect(shortINR(100000)).toBe('₹1L');
        expect(shortINR(24000000)).toBe('₹2.4Cr');
    });
});
