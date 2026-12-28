// Phase 1e (13 Dec 2026): purchase value + loan EMI reminder (owner only).
import { describe, it, expect } from 'vitest';
import {
    assetId, assetOf, makeAsset, setValues, valueTotal, setLoan, emiDate, nextEmiMonth, emiDue, payEmi, unpayLastEmi, closeLoan, bankNames
} from '../src/features/units/assetMath.js';
import { emiToPay } from '../src/features/home/homePay.js';

const R = 'rig-1';
const NOW = new Date('2026-12-13T10:00:00+05:30');

describe('purchase value', () => {
    it('prices per vehicle; empty = not said; bad number refused', () => {
        const r = setValues(null, R, { a: '42,00,000', b: '₹ 14,50,000', c: '' }, NOW);
        expect(r.asset.values).toEqual({ a: { price: 4200000 }, b: { price: 1450000 } });
        expect(r.asset.answers.value).toBe('done');
        expect(valueTotal(r.asset)).toBe(5650000);
        expect(setValues(r.asset, R, { b: '' }, NOW).asset.values).toEqual({ a: { price: 4200000 } });
        expect(setValues(null, R, { a: 'abc' }).error).toBeTruthy();
        expect(assetOf([r.asset], R)?.id).toBe(assetId(R));
    });
});

describe('loan reminder', () => {
    const loan = (today = '2026-12-13', extra = {}) => setLoan(null, R, { on: true, amount: '85,000', day: 5, bank: ' SBI ', before: 3, ...extra }, today, NOW);
    it('No = no loan; Yes needs amount and day; first EMI this month or next', () => {
        expect(setLoan(null, R, { on: false }, '2026-12-13').asset).toMatchObject({ answers: { loan: 'no' } });
        expect(setLoan(null, R, { on: true, amount: '', day: 5 }, '2026-12-13').error).toMatch(/amount/);
        expect(setLoan(null, R, { on: true, amount: 100, day: 0 }, '2026-12-13').error).toMatch(/date/);
        expect(loan().asset.loan).toMatchObject({ amount: 85000, day: 5, bank: 'SBI', before: 3, startMonth: '2027-01' });
        expect(loan('2026-12-03').asset.loan.startMonth).toBe('2026-12');
    });
    it('due card 3 days before, red after the date until paid; next month after Paid', () => {
        const a = loan().asset;
        expect(emiDue(a, '2027-01-01')).toBe(null);
        expect(emiDue(a, '2027-01-02')).toMatchObject({ month: '2027-01', date: '2027-01-05', amount: 85000, days: 3, over: false });
        expect(emiDue(a, '2027-01-09')).toMatchObject({ days: -4, over: true });
        const p = payEmi(a, R, { month: '2027-01', on: '2027-01-05', amount: '85000' }, NOW).asset;
        expect(nextEmiMonth(p.loan)).toBe('2027-02');
        expect(emiDue(p, '2027-01-09')).toBe(null);
        expect(emiDue(p, '2027-02-02')?.month).toBe('2027-02');
        expect(payEmi(a, R, { month: '2027-01', on: '', amount: 1 }).error).toBeTruthy();
    });
    it('day 31 in a short month; closed loan = no reminder; changing keeps paid months', () => {
        expect(emiDate({ day: 31 }, '2027-02')).toBe('2027-02-28');
        const a = loan().asset;
        expect(emiDue(closeLoan(a, R, '2027-01-02').asset, '2027-01-04')).toBe(null);
        const p = payEmi(a, R, { month: '2027-01', on: '2027-01-05', amount: 85000 }).asset;
        const changed = setLoan(p, R, { on: true, amount: 90000, day: 10, bank: 'SBI' }, '2027-01-20').asset;
        expect(changed.loan).toMatchObject({ amount: 90000, startMonth: '2027-01', paid: [{ month: '2027-01' }] });
    });
    it('take back the last EMI paid: that month is due again', () => {
        const a = loan().asset;
        expect(unpayLastEmi(a, R).error).toBeTruthy();
        const p = payEmi(a, R, { month: '2027-01', on: '2027-01-05', amount: 85000 }).asset;
        const back = unpayLastEmi(p, R, NOW);
        expect(back.removed).toMatchObject({ month: '2027-01', amount: 85000 });
        expect(back.asset.loan.paid).toEqual([]);
        expect(emiDue(back.asset, '2027-01-09')).toMatchObject({ month: '2027-01', over: true });
    });
    it('a loan of 40 months: only the last 36 paid ones are kept, the old ones are never asked again', () => {
        let a = loan().asset; const months = []; // 2027-01 on
        for (let i = 0; i < 40; i++) { const m = nextEmiMonth(a.loan); months.push(m); a = payEmi(a, R, { month: m, on: `${m}-05`, amount: 85000 }, NOW).asset; }
        expect(months.at(-1)).toBe('2030-04'); expect(new Set(months).size).toBe(40);
        expect(a.loan.paid).toHaveLength(36);
        expect(nextEmiMonth(a.loan)).toBe('2030-05');
        expect(emiToPay([a], [R], '2030-04-20')).toEqual([]);
        expect(emiToPay([a], [R], '2030-06-01')).toEqual([{ rigId: R, amount: 170000, months: 2, bank: 'SBI' }]);
    });
    it('bank chips: usual ones + own names, no repeats', () => {
        const a = makeAsset(R, { loan: { on: true, bank: 'Cholamandalam' } });
        expect(bankNames([a, makeAsset('r2', { loan: { on: true, bank: 'sbi' } })])).toEqual(['SBI', 'HDFC', 'Shriram', 'Cholamandalam']);
    });
});
