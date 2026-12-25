import { describe, it, expect } from 'vitest';
import { pressKey } from '../src/ui/numPad.js';

const type = (keys, opts = {}, from = '') => keys.reduce((t, k, i) => pressKey(t, k, { ...opts, fresh: opts.fresh && i === 0 }), from);

describe('our number pad', () => {
    it('types digits, 00 and deletes', () => {
        expect(type(['1', '2', '00'])).toBe('1200');
        expect(type(['00', '0', '5'])).toBe('5');
        expect(type(['1', '2', '⌫'])).toBe('1');
    });
    it('the first key writes a new number', () => {
        expect(type(['4', '5'], { fresh: true }, '2000')).toBe('45');
        expect(type(['⌫'], { fresh: true }, '2000')).toBe('200'); // one digit, never the whole number
        expect(type(['⌫', '5'], { fresh: true }, '2000')).toBe('2005');
        expect(type(['4'], {}, '2000')).toBe('20004');
    });
    it('one point, only where parts of a number are allowed', () => {
        expect(type(['9', '4', '.', '5', '.', '2'], { decimal: true })).toBe('94.52');
        expect(type(['.', '5'], { decimal: true })).toBe('0.5');
        expect(type(['9', '.', '5'])).toBe('95');
    });
    it('minus on and off, and no more than the box holds', () => {
        expect(type(['−', '8'], { decimal: true })).toBe('-8');
        expect(type(['−', '8', '−'], { decimal: true })).toBe('8');
        expect(type(['1', '2', '3', '4'], { max: 3 })).toBe('123');
        expect(type(['1', '2', '00'], { max: 3 })).toBe('12');
    });
    it('phone numbers keep their first 0', () => expect(type(['0', '4', '5'], { zero: true })).toBe('045'));
});
