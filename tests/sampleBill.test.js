import { describe, it, expect } from 'vitest';
import { sampleBill, shouldWelcome } from '../src/features/onboarding/sampleBill.js';
import { computeBillTotals } from '../src/core/slabEngine.js';

const rates = {
    baseDrillingRate: 90, pvc7Rate: 420, pvc10Rate: 650, gstPercentage: 18, boreBataRate: 2000,
    slabRates: [{ start: 0, end: 300, rate: 90 }, { start: 300, end: 600, rate: 100 }, { start: 600, end: 1000, rate: 120 }]
};

describe('sample bill', () => {
    it('uses the same maths as a real bill (450 ft, 40 ft 7", ₹20,000 advance)', () => {
        const s = sampleBill(rates);
        const real = computeBillTotals(rates, { drillingType: 'new', totalDepth: 450, oldBoreDepth: 0, baseDrillingRate: 90, pvc7Length: 40, pvc10Length: 0,
            gstEnabled: false, collarCapCost: 0, transportSurveyCost: 0, customExtraAmount: 0, discountAmount: 0, advancePaidAmount: 20000, extraItems: [] });
        expect(s.depth).toBe(450);
        expect(s.total).toBe(real.grandTotal);
        expect(s.lines.reduce((n, l) => n + l.amount, 0)).toBe(real.grandTotal);
        expect(s.balance).toBe(real.grandTotal - 20000);
    });

    it('stays inside a short rate card', () => {
        expect(sampleBill({ ...rates, slabRates: [{ start: 0, end: 300, rate: 90 }] }).depth).toBe(300);
    });

    it('works with no rates at all', () => {
        const s = sampleBill({});
        expect(s.total).toBeGreaterThan(0);
        expect(Number.isFinite(s.balance)).toBe(true);
    });
});

describe('welcome screens', () => {
    it('once, only with no bills, a real name and nothing else open', () => {
        expect(shouldWelcome({ done: null, bills: 0, placeholderName: false, busy: false })).toBe(true);
        expect(shouldWelcome({ done: '1', bills: 0, placeholderName: false, busy: false })).toBe(false);
        expect(shouldWelcome({ done: null, bills: 2, placeholderName: false, busy: false })).toBe(false);
        expect(shouldWelcome({ done: null, bills: 0, placeholderName: true, busy: false })).toBe(false);
        expect(shouldWelcome({ done: null, bills: 0, placeholderName: false, busy: true })).toBe(false);
    });
});
