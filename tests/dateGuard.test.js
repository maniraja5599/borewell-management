import { describe, it, expect } from 'vitest';
import { keepDay } from '../src/ui/dateGuard.js';

describe('a date box with a last day', () => {
    const today = '2026-12-24';
    it('a later day becomes today', () => {
        expect(keepDay('2026-12-25', today, today)).toBe(today);
        expect(keepDay('2027-01-01', today, today)).toBe(today);
    });
    it('today, a day before, empty and boxes without a last day stay', () => {
        for (const v of ['2026-12-24', '2026-11-30', '']) expect(keepDay(v, today, today)).toBe(v);
        expect(keepDay('2027-05-01', '', today)).toBe('2027-05-01'); // papers valid till
    });
    it('a popup left open past midnight takes the new day', () => expect(keepDay('2026-12-24', '2026-12-23', today)).toBe(today));
});
