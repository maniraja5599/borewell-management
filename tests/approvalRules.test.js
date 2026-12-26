import { describe, it, expect } from 'vitest';
import { askRuleOn, billSaveQuestion, grantCovers, grantOf } from '../src/features/approvals/approvalRules.js';
import { kindsOf, defaultKinds } from '../src/features/reminders/phoneReminders.js';

const res = (o) => ({ docType: 'INVOICE', grandTotal: 90000, totalBeforePaymentDiscount: 90000, discountAmount: 0, ...o });
const old = (o) => ({ id: 7, billNo: 'A-7', snapshot: res(o) });

describe('ask the owner: rules', () => {
    it('first three on, the two that stop staff are off until the owner turns them on', () => {
        expect(['skip_work', 'pay_edit', 'pay_remove', 'bill_delete', 'discount', 'bill_change'].map((k) => askRuleOn({}, k))).toEqual([true, true, true, true, false, false]);
        expect(askRuleOn({ approvals: { pay_change: false } }, 'pay_edit')).toBe(false);
    });
    it('nothing is asked when the rules are off (as today)', () => {
        expect(billSaveQuestion({}, { res: res({ discountAmount: 5000 }) })).toBe(null);
        expect(billSaveQuestion({}, { old: old(), res: res({ grandTotal: 1, totalBeforePaymentDiscount: 1 }) })).toBe(null);
    });
    it('discount: only a bigger one is asked', () => {
        const b = { approvals: { discount: true } };
        expect(billSaveQuestion(b, { res: res({ discountAmount: 2000 }), cust: 'Ravi' })).toMatchObject({ kind: 'discount', bill: 'new', info: { discount: 2000, cust: 'Ravi' } });
        expect(billSaveQuestion(b, { old: old({ discountAmount: 2000 }), res: res({ discountAmount: 2000 }) })).toBe(null);
        expect(billSaveQuestion(b, { res: res() })).toBe(null);
    });
    it('saved bill: a new total is asked; a discount given with a payment is not a new total; quotations are free', () => {
        const b = { approvals: { bill_change: true } };
        expect(billSaveQuestion(b, { old: old(), res: res({ grandTotal: 80000, totalBeforePaymentDiscount: 80000 }) })).toMatchObject({ kind: 'bill_change', bill: '7', info: { total: 90000, toTotal: 80000 } });
        expect(billSaveQuestion(b, { old: old({ grandTotal: 88000, paymentDiscount: 2000 }), res: res({ grandTotal: 88000, paymentDiscount: 2000 }) })).toBe(null);
        expect(billSaveQuestion(b, { old: old({ docType: 'QUOTATION' }), res: res({ grandTotal: 1, totalBeforePaymentDiscount: 1 }) })).toBe(null);
    });
    it('an OK covers exactly what was allowed', () => {
        const q = billSaveQuestion({ approvals: { discount: true } }, { res: res({ discountAmount: 2000 }), cust: 'Ravi' });
        const g = grantOf({ id: 'x', kind: 'discount', bill: 'new', ref: '', info: { discount: 2000, cust: 'ravi ' } });
        expect(grantCovers(g, q)).toBe(true);
        expect(grantCovers(g, { ...q, info: { ...q.info, discount: 2001 } })).toBe(false);
        expect(grantCovers(g, { ...q, info: { ...q.info, cust: 'Mani' } })).toBe(false);
        expect(grantCovers(g, { ...q, ref: 'pay' })).toBe(false);
        expect(grantCovers({ ...g, at: Date.now() - 8 * 86400000 }, q)).toBe(false);
        const t = grantOf({ id: 'y', kind: 'bill_change', bill: '7', ref: '', info: { toTotal: 80000 } });
        expect(grantCovers(t, { kind: 'bill_change', bill: '7', info: { toTotal: 80000 } })).toBe(true);
        expect(grantCovers(t, { kind: 'bill_change', bill: '7', info: { toTotal: 70000 } })).toBe(false);
    });
    it('phone alerts: owners have the six instant kinds, also when alerts were on before; managers never', () => {
        expect(defaultKinds('owner')).toHaveLength(13);
        expect(kindsOf({ kinds: ['papers'] }, 'owner')).toEqual(['papers', 'bill', 'paid', 'spent', 'ask', 'joined', 'today']);
        expect(kindsOf({ kinds: ['bill'], v: 2 }, 'owner')).toEqual(['bill', 'today', 'spent']);
        expect(kindsOf({ kinds: ['bill'], v: 4 }, 'owner')).toEqual(['bill']);
        expect(kindsOf({ kinds: ['papers', 'ask'], v: 2 }, 'owner')).toEqual(['papers', 'ask']);
        expect(kindsOf({ kinds: ['papers', 'ask'], v: 2 }, 'manager')).toEqual(['papers']);
    });
});
