import { describe, it, expect } from 'vitest';
import { initials, planChip, townOf } from '../src/features/account/profileHero.js';

describe('Menu profile banner (P1)', () => {
    it('initials for a business with no logo', () => {
        expect(initials('ANJANEYA BOREWELLS')).toBe('AB');
        expect(initials('Sri Murugan Borewells')).toBe('SM');
        expect(initials('Ganesh')).toBe('GA');
        expect(initials('')).toBe('?');
    });
    it('town is the last part of the address, pin code dropped', () => {
        expect(townOf('12, Main Road, Rasipuram')).toBe('Rasipuram');
        expect(townOf('Namakkal')).toBe('Namakkal');
        expect(townOf('Salem - 636001')).toBe('Salem');
        expect(townOf('')).toBe('');
    });
    it('plan chip: count, or renew when a rig ended', () => {
        expect(planChip({ count: 1, ended: [] })).toEqual({ text: 'Plan: 1 rig', bad: false });
        expect(planChip({ count: 2, ended: [] })).toEqual({ text: 'Plan: 2 rigs', bad: false });
        expect(planChip({ count: 2, ended: [{ rig: { name: 'Rig 1' } }] })).toEqual({ text: 'Rig 1 — renew', bad: true });
        expect(planChip({ count: 0, ended: [] })).toBe(null);
    });
});
