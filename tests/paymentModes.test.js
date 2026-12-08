import { describe, it, expect } from 'vitest';
import { paymentModes, modeIsCash, addMode, renameMode, removeMode, setModeCash, quickAmounts, BUILTIN_MODES } from '../src/features/payments/paymentModes.js';
import { isCashPayment } from '../src/features/cash/cashMath.js';

describe('payment modes', () => {
    it('starts with Cash, UPI, Bank, Cheque; Cash is always first and cash in hand', () => {
        expect(paymentModes({}).map((m) => m.label)).toEqual(['Cash', 'UPI', 'Bank', 'Cheque']);
        expect(paymentModes({ paymentModes: [{ label: 'UPI' }] }).map((m) => m.label)).toEqual(['Cash', 'UPI']);
        expect(modeIsCash({}, 'Cash')).toBe(true);
        expect(modeIsCash({}, 'UPI')).toBe(false);
    });
    it('adds, renames, removes; Cash and app words are protected', () => {
        let list = paymentModes({});
        const a = addMode(list, '  Driver   cash ', true);
        expect(a.label).toBe('Driver cash');
        list = a.list;
        expect(modeIsCash({ paymentModes: list }, 'driver cash')).toBe(true);
        expect(addMode(list, 'upi').error).toMatch(/already/);
        expect(addMode(list, 'Advance').error).toBeTruthy();
        expect(addMode(list, ' ').error).toBeTruthy();
        expect(renameMode(list, 'Cash', 'Money').error).toBeTruthy();
        expect(removeMode(list, 'Cash').error).toBeTruthy();
        list = renameMode(list, 'Driver cash', 'Site cash').list;
        expect(list.map((m) => m.label)).toContain('Site cash');
        list = setModeCash(list, 'Site cash', false).list;
        expect(modeIsCash({ paymentModes: list }, 'Site cash')).toBe(false);
        list = removeMode(list, 'Site cash').list;
        expect(list.map((m) => m.label)).toEqual(BUILTIN_MODES.map((m) => m.label));
    });
    it('a payment in a "cash in hand" mode counts in cash in hand', () => {
        expect(isCashPayment({ mode: 'Driver cash', inHand: true })).toBe(true);
        expect(isCashPayment({ mode: 'GPay Ravi' })).toBe(false);
        expect(isCashPayment({ mode: 'Cash' })).toBe(true);
    });
    it('quick amounts: Full Due, 25K, 50K, 1L; bigger than the balance are off', () => {
        const q = quickAmounts(60000);
        expect(q.map((x) => x.label)).toEqual(['Full Due', '₹25K', '₹50K', '₹1L']);
        expect(q.map((x) => x.off)).toEqual([false, false, false, true]);
        expect(q[0].amount).toBe(60000);
        expect(quickAmounts(0)[0].off).toBe(true);
    });
});
