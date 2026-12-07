import { describe, it, expect } from 'vitest';
import { calculateNewBoreSlabs, clampGraceFt } from '../src/core/slabEngine.js';

// Maruthi Tube Well, 7 Dec 2026: grace feet 2000 billed a 500 ft quotation all at ₹125.
const slabRates = [125, 135, 155, 185, 225].map((rate, i) => ({ start: i ? 201 + i * 100 : 1, span: i ? 100 : 300, rate }));
describe('grace feet limit', () => {
    it('keeps grace feet to 0–50', () => {
        expect(clampGraceFt(2000)).toBe(50);
        expect(clampGraceFt(-3)).toBe(0);
        expect(clampGraceFt('7')).toBe(7);
        expect(clampGraceFt('')).toBe(5);
    });
    it('a 2000 ft grace no longer bills the whole bore at the first rate', () => {
        const r = calculateNewBoreSlabs({ slabRates, baseDrillingRate: 125, slabBufferFt: 2000 }, 500, 125);
        expect(r.slabDetails.map((d) => d.rate)).toEqual([125, 135, 155]);
        expect(r.totalCost).toBe(300 * 125 + 100 * 135 + 100 * 155);
    });
});
