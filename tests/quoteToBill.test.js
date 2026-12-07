import { describe, it, expect } from 'vitest';
import { linkQuoteToNewBill } from '../src/features/bill/quoteToBill.js';
import { shortINR } from '../src/features/customers/CustomerLedgerMixin.js';

const app = (history, fromQuoteId) => ({ history, state: { fromQuoteId }, syncBillPaymentSnapshot() {} });

describe('Make Final Bill from a quotation', () => {
    it('marks the quotation billed and moves its advance (no double cash)', () => {
        const q = { id: 'q1', billNo: 'SM-Q5', snapshot: { docType: 'QUOTATION' }, payments: [{ id: 'adv_q1', amount: 5000, isAdvance: true, date: '2026-12-01', by: { id: 'u1', name: 'Mani' } }] };
        const bill = { id: 'b1', billNo: 'SM-102', snapshot: { docType: 'INVOICE' }, payments: [{ id: 'adv_b1', amount: 5000, isAdvance: true, date: '2026-12-07' }] };
        const a = app([bill, q], 'q1');
        expect(linkQuoteToNewBill(a, bill)).toBe(q);
        expect(q.billedAs.billNo).toBe('SM-102');
        expect(q.payments).toEqual([]);
        expect(q.removedPaymentIds).toEqual(['adv_q1']);
        expect(bill.payments[0].date).toBe('2026-12-01');
        expect(bill.payments[0].by.name).toBe('Mani');
        expect(a.state.fromQuoteId).toBeNull();
    });

    it('keeps the quotation advance when the bill has none', () => {
        const q = { id: 'q1', snapshot: { docType: 'QUOTATION' }, payments: [{ id: 'adv_q1', amount: 5000, isAdvance: true }] };
        const bill = { id: 'b1', billNo: 'SM-102', snapshot: { docType: 'INVOICE' }, payments: [] };
        linkQuoteToNewBill(app([bill, q], 'q1'), bill);
        expect(q.payments.length).toBe(1);
        expect(q.billedAs.billNo).toBe('SM-102');
    });

    it('does nothing for an ordinary new bill or a quotation save', () => {
        const q = { id: 'q1', snapshot: { docType: 'QUOTATION' }, payments: [] };
        expect(linkQuoteToNewBill(app([q], null), { id: 'b', snapshot: { docType: 'INVOICE' } })).toBeNull();
        expect(linkQuoteToNewBill(app([q], 'q1'), { id: 'q2', snapshot: { docType: 'QUOTATION' } })).toBeNull();
        expect(q.billedAs).toBeUndefined();
    });
});

describe('short due amount for the customer chip', () => {
    it('stays short', () => {
        expect(shortINR(63500)).toBe('₹63,500');
        expect(shortINR(120000)).toBe('₹1.2L');
        expect(shortINR(100000)).toBe('₹1L');
        expect(shortINR(24000000)).toBe('₹2.4Cr');
    });
});
