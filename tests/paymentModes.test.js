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
    it('quick amounts: all of it, and the two round amounts below it', () => {
        const q = quickAmounts(60000);
        expect(q.map((x) => x.label)).toEqual(['Full ₹60,000', '₹50,000', '₹25,000']);
        expect(quickAmounts(48500).map((x) => x.amount)).toEqual([48500, 25000, 10000]); expect(quickAmounts(100000).map((x) => x.key)).toEqual(['full', '50k', '25k']); expect(quickAmounts(400).length).toBe(1);
        expect(q[0].amount).toBe(60000);
        expect(quickAmounts(0)[0].off).toBe(true);
    });
});

import { paidLabel } from '../src/features/payments/paidLabel.js';
import { commissionFor, cleanRule, ruleText } from '../src/features/agents/agentMath.js';

describe('bill paper: Advance Paid or Paid', () => {
    it('only the advance → Advance Paid; a payment after the bill → Paid; old bills work', () => {
        expect(paidLabel({ initialAdvanceAmount: 20000, advancePaidAmount: 20000 })).toBe('Advance Paid');
        expect(paidLabel({ initialAdvanceAmount: 20000, advancePaidAmount: 45000 })).toBe('Paid');
        expect(paidLabel({ initialAdvanceAmount: 0, advancePaidAmount: 10000 })).toBe('Paid');
        expect(paidLabel({ advancePaidAmount: 15000 })).toBe('Advance Paid'); // old bill, never paid later
    });
});

describe('agent commission: per ft + extra ₹', () => {
    it('adds the extra once per bore, only for per ft, and old rules keep their shape', () => {
        const bill = { totalDepth: 400, pvc7Length: 60, pvc10Length: 0 };
        expect(commissionFor({ type: 'perft', drill: 5, extra: 1000 }, bill).amount).toBe(3000);
        expect(commissionFor({ type: 'perft', drill: 5 }, bill).amount).toBe(2000);
        expect(cleanRule({ type: 'perft', drill: 5 })).not.toHaveProperty('extra');
        expect(cleanRule({ type: 'fixed', fixed: 3000, extra: 500 })).not.toHaveProperty('extra');
        expect(ruleText({ type: 'perft', drill: 5, extra: 1000 }, (n) => `₹${n}`)).toBe('₹5/ft drilling · + ₹1000 extra');
    });
});
