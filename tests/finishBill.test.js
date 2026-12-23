import { describe, it, expect } from 'vitest';
import { waitingCustomer, billOf, subOf } from '../src/features/onboarding/finishBill.js';

describe('Finish the waiting bill', () => {
    const kumar = { id: '1', name: 'Kumar', village: 'Rasipuram', createdAt: '2026-12-20' };
    it('nobody waits once a bill or quotation was made', () => {
        expect(waitingCustomer({ history: [{ id: 'b' }], customers: [kumar] })).toBeNull();
        expect(waitingCustomer({})).toBeNull();
        expect(waitingCustomer({ history: null, customers: [null, { name: ' ' }], state: null })).toBeNull();
    });
    it('the customer on New Bill, else the last one added', () => {
        expect(waitingCustomer({ customers: [kumar], state: { custName: 'Ravi', custLocation: 'Salem' } })).toMatchObject({ name: 'Ravi', village: 'Salem', rec: null });
        const w = waitingCustomer({ customers: [{ name: 'Old', createdAt: '2026-12-01' }, kumar] });
        expect(w).toMatchObject({ name: 'Kumar', village: 'Rasipuram', rec: kumar });
    });
    it('words', () => {
        expect(billOf('Kumar')).toBe("Finish Kumar's bill");
        expect(subOf({ name: 'Kumar', village: 'Rasipuram' })).toBe('Rasipuram. Only the feet are left.');
        expect(billOf('Sri Lakshmi Narayana Farms')).toBe('Finish the bill');
        expect(subOf({ name: 'Sri Lakshmi Narayana Farms', village: '' })).toBe('Sri Lakshmi Narayana Farms. Only the village and the feet are left.');
        expect(subOf({ name: 'Kumar', village: '' })).toBe('Only the village and the feet are left.');
    });
});
