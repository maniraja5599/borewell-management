import { describe, it, expect } from 'vitest';
import { hintAt } from '../src/features/quick/quickHint.js';

describe('the shortcut bar shows that there is more (29 Dec 2026)', () => {
    it('goes out, rests, comes back to the start, never past its way', () => {
        const at = Array.from({ length: 101 }, (_, i) => hintAt(i / 100, 132));
        expect([at[0], at[50], at[100]]).toEqual([0, 132, 0]);
        expect(Math.max(...at)).toBe(132); expect(Math.min(...at)).toBe(0);
        for (let i = 1; i <= 42; i += 1) expect(at[i]).toBeGreaterThanOrEqual(at[i - 1]);
        for (let i = 56; i <= 100; i += 1) expect(at[i]).toBeLessThanOrEqual(at[i - 1]);
        expect(hintAt(-1, 132) + hintAt(2, 132)).toBe(0);
    });
});
