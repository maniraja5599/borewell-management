import { describe, it, expect } from 'vitest';
import { slabLines, deeperText, pipesText } from '../src/features/bill/drillLook.js';

const res500 = {
    totalDepth: 500, drillingType: 'new',
    slabDetails: [
        { slabIndex: 0, depth: 300, rate: 90, cost: 27000 },
        { slabIndex: 1, depth: 100, rate: 100, cost: 10000 },
        { slabIndex: 2, depth: 100, rate: 120, cost: 12000 }
    ]
};

describe('drillLook — Drilling & Casing card words', () => {
    it('slab line and simple lines for a new bore', () => {
        expect(slabLines(res500)).toEqual({
            title: '500 ft · 3 slabs', total: 49000,
            rows: [
                { label: 'First 300 ft × ₹90', amount: 27000 },
                { label: 'Next 100 ft × ₹100', amount: 10000 },
                { label: 'Next 100 ft × ₹120', amount: 12000 }
            ]
        });
        expect(slabLines({ totalDepth: 200, slabDetails: [{ slabIndex: 0, depth: 200, rate: 90, cost: 18000 }] }).title).toBe('200 ft · 1 slab');
        expect(slabLines({ totalDepth: 0, slabDetails: [] })).toBeNull();
    });
    it('Re-Bore has its own lines', () => {
        expect(slabLines({ ...res500, drillingType: 'repair' })).toBeNull();
    });
    it('Deeper: rates this bill reaches, or the next two', () => {
        expect(deeperText([], res500)).toBe('Deeper: ₹100, ₹120');
        expect(deeperText([{ rate: 90 }, { rate: 100 }, { rate: 120 }, { rate: 150 }], { slabDetails: [] })).toBe('Deeper: ₹100, ₹120');
        expect(deeperText([{ rate: 90 }], { slabDetails: [] })).toBe('');
        expect(deeperText([], { slabDetails: [{ slabIndex: 0, rate: 90 }] })).toBe('');
    });
    it('pipes: whole and half', () => {
        expect(pipesText(40)).toBe('2 pipes');
        expect(pipesText(20)).toBe('1 pipe');
        expect(pipesText(30)).toBe('1.5 pipes');
        expect(pipesText(2400)).toBe('120 pipes');
        expect(pipesText(60, 30)).toBe('2 pipes');
    });
});
