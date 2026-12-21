import { describe, it, expect } from 'vitest';
import { rowLook } from '../src/features/bill/beforeSave.js';
import { advanceModeFields, advancePaidByOf } from '../src/features/bill/advanceMode.js';
import { isCashPayment } from '../src/features/cash/cashMath.js';

describe('Before you save rows', () => {
    it('empty rows say Add', () => {
        expect(rowLook('discount', { amount: 0 })).toEqual({ add: true });
        expect(rowLook('advance', { amount: 0 })).toEqual({ add: true });
        expect(rowLook('note', { text: '' })).toEqual({ add: true });
    });
    it('filled rows show the amount, how it came, ✕', () => {
        expect(rowLook('discount', { amount: 1000 })).toMatchObject({ value: '− ₹1,000', clear: true });
        expect(rowLook('advance', { amount: 20000, paidBy: 'upi' })).toMatchObject({ value: '− ₹20,000', sub: 'UPI', clear: true });
        expect(rowLook('advance', { amount: 20000 })).toMatchObject({ sub: 'Cash' });
        expect(rowLook('advance', { amount: 5000, locked: true })).toMatchObject({ clear: false, sub: 'Change it in Payments ›' });
        expect(rowLook('note', { text: 'Water at 380 ft' })).toEqual({ sub: 'Water at 380 ft', edit: true });
    });
});

describe('Advance Cash / UPI / Bank', () => {
    it('cash stays mode Advance and counts in hand; UPI / Bank do not', () => {
        expect(advanceModeFields('cash')).toEqual({ mode: 'Advance' });
        expect(advanceModeFields(undefined)).toEqual({ mode: 'Advance' });
        expect(isCashPayment({ ...advanceModeFields('cash'), isAdvance: true })).toBe(true);
        expect(isCashPayment({ ...advanceModeFields('upi'), isAdvance: true })).toBe(false);
        expect(isCashPayment({ ...advanceModeFields('bank'), isAdvance: true })).toBe(false);
    });
    it('reads a saved bill back; old bills read as cash', () => {
        expect(advancePaidByOf({ payments: [{ isAdvance: true, mode: 'UPI' }] })).toBe('upi');
        expect(advancePaidByOf({ payments: [{ isAdvance: true, mode: 'Bank' }] })).toBe('bank');
        expect(advancePaidByOf({ payments: [{ isAdvance: true, mode: 'Advance' }] })).toBe('cash');
        expect(advancePaidByOf({ payments: [] })).toBe('cash');
        expect(advancePaidByOf(null)).toBe('cash');
    });
});
