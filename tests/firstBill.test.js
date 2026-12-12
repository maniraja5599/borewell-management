import { describe, it, expect } from 'vitest';
import { nextStep, quickTotal } from '../src/features/onboarding/firstBill.js';

describe('first bill quick form', () => {
    it('next step: customer + village, then depth, then ready', () => {
        expect(nextStep({})).toBe(2);
        expect(nextStep({ name: 'Murugan' })).toBe(2);
        expect(nextStep({ name: 'Murugan', village: 'Paramathi' })).toBe(3);
        expect(nextStep({ name: 'Murugan', village: 'Paramathi', depth: '450' })).toBe(4);
    });
    it('total uses the business rates; no depth = 0', () => {
        expect(quickTotal({}, { depth: 0 })).toBe(0);
        const t = quickTotal({ pvc7Rate: 400 }, { depth: 450, casing: 60 });
        expect(t).toBeGreaterThan(40000);
        expect(quickTotal({ pvc7Rate: 400 }, { depth: 450, casing: 0 })).toBeLessThan(t);
    });
});
