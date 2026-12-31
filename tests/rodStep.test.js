import { describe, expect, it } from 'vitest';
import { ROD_FT, rodFt, rodsText } from '../src/features/bill/rodStep.js';

describe('depth in rods', () => {
    it('one rod is 20 ft until the company says another length', () => {
        expect(ROD_FT).toBe(20);
        expect(rodFt(undefined)).toBe(20);
        expect(rodFt({})).toBe(20);
        expect(rodFt({ rodLengthFt: 15 })).toBe(15);
        expect(rodFt({ rodLengthFt: '10' })).toBe(10);
        for (const bad of [0, -5, 400, 'x', null]) expect(rodFt({ rodLengthFt: bad })).toBe(20);
    });
    it('says how many rods a depth is', () => {
        expect(rodsText(500, 20)).toBe('500 ft = 25 rods');
        expect(rodsText(510, 20)).toBe('510 ft = 25 rods + 10 ft');
        expect(rodsText(20, 20)).toBe('20 ft = 1 rod');
        expect(rodsText(1200, 20)).toBe('1,200 ft = 60 rods');
        expect(rodsText('', 15)).toBe('1 rod = 15 ft');
        expect(rodsText(12, 20)).toBe('1 rod = 20 ft');
    });
});
