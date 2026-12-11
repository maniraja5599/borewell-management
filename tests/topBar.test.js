import { describe, it, expect } from 'vitest';
import { topBarSub } from '../src/features/bill/topBar.js';
const fmt = (n) => `₹${n}`;
describe('top bar (option B2)', () => {
    it('sub line', () => {
        expect(topBarSub({ grandTotal: 0 }, fmt)).toBe('Type depth to start');
        expect(topBarSub({ grandTotal: 82030, advancePaidAmount: 20000, balancePayable: 62030 }, fmt)).toBe('Advance ₹20000 · Balance ₹62030');
        expect(topBarSub({ grandTotal: 500 }, fmt)).toBe('No advance yet');
    });
});

import { dateTag } from '../src/features/bill/topBar.js';
import { viewportFor } from '../src/ui/phoneScale.js';
describe('dateTag', () => {
    it('names today, yesterday and future days', () => {
        expect(dateTag(0)).toBe('TODAY');
        expect(dateTag(1)).toBe('YESTERDAY');
        expect(dateTag(5)).toBe('');
        expect(dateTag(-1)).toBe('TOMORROW');
        expect(dateTag(-3)).toBe('IN 3 DAYS');
    });
});
describe('viewportFor', () => {
    it('draws phones 411 wide, leaves 411 phones and tablets alone', () => {
        expect(viewportFor(360)).toMatch(/^width=411,/);
        expect(viewportFor(430)).toMatch(/^width=411,/);
        expect(viewportFor(411)).toMatch(/device-width/);
        expect(viewportFor(800)).toMatch(/device-width/);
    });
});

import { headLines } from '../src/features/bill/topBar.js';
describe('headLines', () => {
    it('splits drilling, casing and the rest', () => {
        const res = { grandTotal: 82030, slabDetails: [{ cost: 50000 }, { cost: 8500 }], oldBoreCost: 0, pvc7Cost: 8000, pvc10Cost: 0 };
        expect(headLines(res)).toEqual([['Drilling', 58500], ['Casing', 8000], ['Others', 15530]]);
    });
    it('is empty without a total and drops zero lines', () => {
        expect(headLines({ grandTotal: 0 })).toEqual([]);
        expect(headLines({ grandTotal: 1000, slabDetails: [{ cost: 1000 }] })).toEqual([['Drilling', 1000]]);
    });
});

describe('headLines re-bore', () => {
    it('counts the flushing line once', () => {
        const res = { grandTotal: 151110, oldBoreCost: 20000, slabDetails: [{ cost: 20000 }, { cost: 74050 }], pvc7Cost: 16000, pvc10Cost: 35000 };
        expect(headLines(res)).toEqual([['Drilling', 94050], ['Casing', 51000], ['Others', 6060]]);
    });
});
