// Regression tests: the billing engine must give exactly the same results as the original app.
// Golden fixtures were recorded from the pre-refactor app.js (see git history).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
    normalizeSlabArray,
    calculateNewBoreSlabs,
    calculateRepairBoreSlabs,
    computeBillTotals,
    slabLadderEnd
} from '../src/core/slabEngine.js';

const load = (f) => JSON.parse(readFileSync(new URL(`./fixtures/${f}`, import.meta.url), 'utf8'));

const RATE_SETS = {
    default: { slabBufferFt: 5, oldBoreRate: 40, baseDrillingRate: 90, slabRates: null },
    buffer0: { slabBufferFt: 0, oldBoreRate: 45, baseDrillingRate: 100, slabRates: null },
    custom: {
        slabBufferFt: 10, oldBoreRate: 50, baseDrillingRate: 95,
        slabRates: [{ span: 200, rate: 95 }, { span: 100, rate: 110 }, { span: 150, rate: 140 }, { span: 100, rate: 180 }]
    }
};

describe('slab engine matches original app (golden)', () => {
    const golden = load('slab-golden.json');
    it('has fixtures', () => expect(golden.length).toBeGreaterThan(1000));

    for (const { k, v } of golden) {
        const [set, kind, ...args] = k.split('|');
        const rates = structuredClone(RATE_SETS[set]);
        it(k, () => {
            let got;
            if (kind === 'normalize') got = normalizeSlabArray(rates.slabRates, rates.baseDrillingRate);
            else if (kind === 'new') got = calculateNewBoreSlabs(rates, Number(args[1]), Number(args[0]));
            else got = calculateRepairBoreSlabs(rates, Number(args[1]), Number(args[2]), Number(args[0]));
            // The original app charged nothing when the old bore was only cleaned (no new depth). Put right on 28 Dec 2026.
            const only = kind === 'repair' && Number(args[1]) > 0 && Number(args[2]) === 0;
            if (only) expect(got).toMatchObject({ totalCost: Number(args[1]) * rates.oldBoreRate, slabDetails: [{ slabIndex: -1, depth: Number(args[1]) }] });
            else expect(got).toEqual(v);
        });
    }
});

describe('bill totals match original app (golden)', () => {
    for (const [i, { state, rates, result }] of load('totals-golden.json').entries()) {
        // Only the old bore cleaned: its charge was shown but not in the total (put right on 28 Dec 2026).
        const only = state.drillingType === 'repair' && state.oldBoreDepth > 0 && !state.totalDepth;
        if (only) {
            it(`case ${i}: the flushing is in the total`, () => expect(computeBillTotals(rates, state)).toMatchObject({
                drillingCost: result.oldBoreCost, grandTotal: result.grandTotal + result.oldBoreCost, balancePayable: result.balancePayable + result.oldBoreCost
            }));
            continue;
        }
        // Older bills: every original field unchanged; the newer fields (other items, payment
        // discount) are empty and the total before payment discount equals the grand total.
        it(`case ${i}`, () => expect(computeBillTotals(rates, state)).toEqual({
            ...result, extraItems: [], extraItemsCost: 0, paymentDiscount: 0, totalBeforePaymentDiscount: result.grandTotal
        }));
    }
});

describe('slab engine rules', () => {
    const rates = RATE_SETS.default;
    const feet = (r) => r.slabDetails.reduce((s, x) => s + x.depth, 0);

    it('bills every foot exactly once', () => {
        for (let d = 0; d <= 2500; d += 37) expect(feet(calculateNewBoreSlabs(rates, d, 90))).toBe(d);
    });

    it('applies the buffer: 305 ft stays in the first slab, 306 ft moves on', () => {
        expect(calculateNewBoreSlabs(rates, 305, 90).totalCost).toBe(305 * 90);
        expect(calculateNewBoreSlabs(rates, 306, 90).totalCost).toBe(300 * 90 + 6 * 100);
    });

    it('re-bore charges flushing rate for the old depth', () => {
        const r = calculateRepairBoreSlabs(rates, 200, 450, 90);
        expect(r.slabDetails[0]).toMatchObject({ slabIndex: -1, depth: 200, rate: 40, cost: 8000 });
        expect(feet(r)).toBe(450);
    });

    it('never lets discount or advance push totals below zero', () => {
        const t = computeBillTotals({ ...rates, pvc7Rate: 400, pvc10Rate: 700, boreBataRate: 2000, gstPercentage: 18 },
            { drillingType: 'new', totalDepth: 100, oldBoreDepth: 0, pvc7Length: 0, pvc10Length: 0, collarCapCost: 0,
              transportSurveyCost: 0, customExtraAmount: 0, discountAmount: 1e9, advancePaidAmount: 1e9, gstEnabled: true });
        expect(t.grandTotal).toBe(0);
        expect(t.balancePayable).toBe(0);
    });
});

describe('slab ladder end (new-bill depth limit)', () => {
    it('is the end of the last slab the rate card defines', () => {
        expect(slabLadderEnd(RATE_SETS.custom)).toBe(550);
        expect(slabLadderEnd({ slabRates: [{ span: 300, rate: 90 }, { span: 100, rate: 100 }] })).toBe(400);
    });
    it('uses the built-in ladder when the rate card has no slabs', () => {
        const defaults = normalizeSlabArray(null);
        expect(slabLadderEnd(RATE_SETS.default)).toBe(defaults[defaults.length - 1].end);
        expect(slabLadderEnd(undefined)).toBe(defaults[defaults.length - 1].end);
    });
});
