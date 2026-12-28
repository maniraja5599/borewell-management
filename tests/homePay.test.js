// Home: "To pay" (EMI) and who has the cash (28 Dec 2026).
import { describe, it, expect } from 'vitest';
import { emiToPay, holderFacts, gaveText } from '../src/features/home/homePay.js';
import { setLoan, payEmi, closeLoan } from '../src/features/units/assetMath.js';

const loan = (rig, amount = 1000) => setLoan(null, rig, { on: true, amount, day: 5, bank: 'SBI', before: 3 }, '2026-10-01').asset;

describe('emiToPay', () => {
    it('every month not marked paid up to this one; a closed loan, another rig and a broken month count nothing', () => {
        const a = loan('r1');
        expect(emiToPay([a], ['r1'], '2026-09-30')).toEqual([]);
        expect(emiToPay([a], ['r1'], '2026-12-28')).toEqual([{ rigId: 'r1', amount: 3000, months: 3, bank: 'SBI' }]);
        const p = payEmi(a, 'r1', { month: '2026-11', on: '2026-11-05', amount: 1000 }).asset;
        expect(emiToPay([p], ['r1'], '2026-12-28')[0]).toMatchObject({ amount: 2000, months: 2 });
        expect(emiToPay([closeLoan(a, 'r1', '2026-12-01').asset], ['r1'], '2026-12-28')).toEqual([]);
        expect(emiToPay([a], ['r2'], '2026-12-28')).toEqual([]);
        expect(emiToPay([{ ...a, loan: { ...a.loan, startMonth: '' } }], ['r1'], '2026-12-28')).toEqual([]);
        expect(emiToPay(null, ['r1'], '2026-12-28')).toEqual([]);
    });
});

describe('holderFacts and gaveText', () => {
    it('the rig of the last line, the last day they gave cash back; deleted lines and UPI are left out', () => {
        const f = holderFacts([
            { holderId: 'm', type: 'expense', date: '2026-12-01', rigId: 'r1' },
            { holderId: 'm', type: 'handover', date: '2026-12-25' },
            { holderId: 'm', type: 'expense', date: '2026-12-27', rigId: 'r9', deleted: true },
            { holderId: 'k', type: 'handover', date: '2026-12-28', deleted: true }, null
        ], [
            { rigId: 'r2', payments: [{ mode: 'Cash', amount: 5, date: '2026-12-20', by: { id: 'm' } }, null] },
            { rigId: 'r3', payments: [{ mode: 'UPI', amount: 5, date: '2026-12-26', by: { id: 'm' } }] },
            { rigId: 'r4', payments: 'x' }, null
        ]);
        expect(f.get('m')).toMatchObject({ rigId: 'r2', gave: '2026-12-25' });
        expect(f.has('k')).toBe(false);
        expect(holderFacts(null, null).size).toBe(0);
    });
    it('gave back today / yesterday / days ago; never = nothing', () => {
        expect(gaveText('2026-12-28', '2026-12-28')).toBe('gave back today');
        expect(gaveText('2026-12-27', '2026-12-28')).toBe('gave back yesterday');
        expect(gaveText('2026-12-25', '2026-12-28')).toBe('gave back 3 days ago');
        expect(gaveText('', '2026-12-28')).toBe('');
    });
});
