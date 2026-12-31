import { describe, it, expect } from 'vitest';
import { computeBillTotals } from '../src/core/slabEngine.js';
import { billFeet, casingFeet, depthText, drilledText, newFeet, slabGroups } from '../src/core/bores.js';
import { hammerOffOf, ratesForSavedBill, ratesForSnapshot } from '../src/core/billRates.js';
import { smallCard } from '../src/core/boreSize.js';
import { hammerExample, hammerLineText } from '../src/features/bill/hammerLine.js';
import { DEPTH_SLABS_DEFINITION } from '../src/config/constants.js';

const rates = { baseDrillingRate: 90, oldBoreRate: 40, slabBufferFt: 5, pvc7Rate: 400, pvc10Rate: 700, boreBataRate: 2000, gstPercentage: 18, slabRates: DEPTH_SLABS_DEFINITION.map((s) => ({ ...s, rate: s.defaultRate })) };
const on = { ...rates, hammerOnBill: true };
const bill = (x = {}) => ({ drillingType: 'new', docType: 'INVOICE', totalDepth: 500, oldBoreDepth: 0, baseDrillingRate: 90, pvc7Length: 0, pvc10Length: 0, gstEnabled: false, collarCapCost: 0, transportSurveyCost: 0, customExtraAmount: 0, discountAmount: 0, advancePaidAmount: 0, extraItems: [], ...x });
const lastRate = (r) => r.slabDetails.filter((d) => d.slabIndex >= 0).at(-1).rate;

describe('hammer feet on every bill', () => {
    it('off = every figure and every key as before', () => {
        for (const d of [0, 1, 299, 300, 303, 500, 2300]) for (const t of ['new', 'repair']) {
            const s = bill({ totalDepth: d, drillingType: t, oldBoreDepth: t === 'repair' ? 200 : 0 });
            const plain = computeBillTotals(rates, s);
            expect(plain).not.toHaveProperty('hammerFt');
            expect(computeBillTotals({ ...rates, hammerOnBill: false }, s)).toEqual(plain);
        }
    });
    it('500 ft drilled: 505 ft on the bill, 5 ft at the last slab rate, the drilled feet stay 500', () => {
        const a = computeBillTotals(rates, bill()); const b = computeBillTotals(on, bill());
        expect(b.totalDepth).toBe(500); expect(b.hammerFt).toBe(5);
        expect(b.drillingCost).toBe(a.drillingCost + 5 * lastRate(a));
        expect(b.grandTotal).toBe(a.grandTotal + 5 * lastRate(a));
        expect(b.slabDetails.at(-1)).toMatchObject({ range: '401–505 ft', depth: 105 });
        expect(b.slabDetails.reduce((t, x) => t + x.cost, 0)).toBe(b.drillingCost);
        expect(b.slabDetails.reduce((t, x) => t + x.depth, 0)).toBe(billFeet(b));
        expect([billFeet(b), depthText(b), drilledText(b), newFeet(b), casingFeet(b)]).toEqual([505, '505 ft', '500 ft', 500, 0]);
    });
    it('the hammer length counts once: grace feet are not used as well, and the hammer feet stay in the last slab', () => {
        const rows = (r, d, x = {}) => computeBillTotals(r, bill({ totalDepth: d, ...x })).slabDetails.map((s) => [s.depth, s.rate]);
        expect(rows(on, 300)).toEqual([[305, 90]]); // same as typing 305 with grace feet
        expect(rows(rates, 305)).toEqual([[305, 90]]);
        expect(rows(on, 303)).toEqual([[300, 90], [8, 100]]);
        expect(rows(on, 303, { hammerEach: 8 })).toEqual([[300, 90], [11, 100]]);
        expect(rows(on, 303, { hammerOff: true })).toEqual(rows(rates, 303)); // not this bill: grace feet as before
        expect(rows(on, 405, { drillingType: 'repair', oldBoreDepth: 200 }).at(-1)).toEqual([10, 120]);
        expect(hammerExample(on, 303)).toMatchObject({ rows: [{ depth: 300 }, { depth: 3, rate: 100 }], total: computeBillTotals(on, bill({ totalDepth: 303 })).drillingCost });
        for (let d = 1; d <= 2400; d += 1) {
            const a = computeBillTotals({ ...rates, slabBufferFt: 0 }, bill({ totalDepth: d })); const b = computeBillTotals(on, bill({ totalDepth: d }));
            expect(b.slabDetails.length).toBe(a.slabDetails.length);
            expect(b.drillingCost - a.drillingCost).toBe(5 * lastRate(a));
        }
    });
    it('a re-bore: only with new feet; only cleaning, or no depth, adds nothing', () => {
        const deep = computeBillTotals(on, bill({ drillingType: 'repair', oldBoreDepth: 300, totalDepth: 500 }));
        expect(deep.hammerFt).toBe(5); expect(deep.slabDetails[0]).toMatchObject({ slabIndex: -1, depth: 300 }); expect(newFeet(deep)).toBe(200);
        for (const s of [bill({ drillingType: 'repair', oldBoreDepth: 300, totalDepth: 300 }), bill({ drillingType: 'repair', oldBoreDepth: 300, totalDepth: 0 }), bill({ totalDepth: 0 })]) {
            expect(computeBillTotals(on, s)).toEqual(computeBillTotals(rates, s));
        }
    });
    it('"Not this bill" and 0 grace feet: nothing added', () => {
        const plain = computeBillTotals(rates, bill());
        const off = computeBillTotals(on, bill({ hammerOff: true }));
        expect(off.hammerOff).toBe(true); delete off.hammerOff; expect(off).toEqual(plain);
        expect(computeBillTotals({ ...on, slabBufferFt: 0 }, bill())).not.toHaveProperty('hammerFt');
        expect(computeBillTotals(rates, bill({ hammerOff: true }))).toEqual(plain);
    });
    it('the pencil: other feet for this bill only, the slabs as on the card', () => {
        const a = computeBillTotals(rates, bill()); const b = computeBillTotals(on, bill({ hammerEach: 8 }));
        expect([b.hammerFt, b.hammerEach, b.slabBufferFt, billFeet(b)]).toEqual([8, 8, 5, 508]);
        expect(b.drillingCost).toBe(a.drillingCost + 8 * lastRate(a));
        expect(computeBillTotals(on, bill({ hammerEach: 5 }))).toEqual(computeBillTotals(on, bill()));
        expect(computeBillTotals(on, bill({ hammerEach: 900 })).hammerFt).toBe(50);
        expect(computeBillTotals(rates, bill({ hammerEach: 8 }))).toEqual(a); // the switch is off
        expect(computeBillTotals(on, bill({ hammerEach: 8, hammerOff: true }))).toEqual(computeBillTotals(on, bill({ hammerOff: true })));
        const saved = { ...b, rates: ratesForSnapshot(on) }; // opened again to edit
        expect(computeBillTotals(ratesForSavedBill(saved, rates), bill({ hammerOff: hammerOffOf(saved), hammerEach: saved.hammerEach }))).toEqual(b);
        expect(hammerLineText(on, { hammerEach: 8 }, b)).toEqual({ off: false, text: '500 + hammer 8 = 508 ft' });
    });
    it('several bores: each bore gets its own hammer feet', () => {
        const bores = [200, 300, 500].map((d) => ({ totalDepth: d, oldBoreDepth: 0, baseDrillingRate: 90, bata: 1000 }));
        const a = computeBillTotals(rates, bill({ bores })); const b = computeBillTotals(on, bill({ bores }));
        expect([b.totalDepth, b.hammerFt, billFeet(b)]).toEqual([1000, 15, 1015]);
        expect(b.bores.map((x) => x.hammerFt)).toEqual([5, 5, 5]);
        expect(b.grandTotal - a.grandTotal).toBe(5 * a.bores.reduce((t, _, i) => t + a.slabDetails.filter((d) => d.bore === i + 1).at(-1).rate, 0));
        expect(slabGroups(b).map((g) => g.depth)).toEqual([205, 305, 505]);
        expect(b.slabDetails[0].range).toBe('Bore 1 · 1–205 ft');
    });
    it('a saved bill opens with the same amount, whatever the card says now', () => {
        const again = (snap, now) => computeBillTotals(ratesForSavedBill(snap, now), bill({ ...snap, hammerOff: hammerOffOf(snap) })).grandTotal;
        const before = { ...computeBillTotals(rates, bill()), rates: ratesForSnapshot(rates) };
        const older = computeBillTotals(rates, bill()); // no rates kept on it
        const withH = { ...computeBillTotals(on, bill()), rates: ratesForSnapshot(on) };
        const not = { ...computeBillTotals(on, bill({ hammerOff: true })), rates: ratesForSnapshot(on) };
        const oldPhone = { ...computeBillTotals(rates, bill()), rates: ratesForSnapshot(on) }; // made by an older app with the new card
        for (const snap of [before, older, withH, not, oldPhone]) for (const now of [rates, on]) expect(again(snap, now)).toBe(snap.grandTotal);
        expect([before, older, withH, not, oldPhone].map(hammerOffOf)).toEqual([false, false, false, true, true]);
    });
    it('the 4.75" card takes the switch along', () => {
        expect(smallCard(on, 90).rates.hammerOnBill).toBe(true);
        expect(smallCard(rates, 90).rates).not.toHaveProperty('hammerOnBill');
    });
    it('the line under Depth and the example', () => {
        const b = computeBillTotals(on, bill());
        expect(hammerLineText(on, {}, b)).toEqual({ off: false, text: '500 + hammer 5 = 505 ft' });
        expect(hammerLineText(on, { hammerOff: true }, computeBillTotals(on, bill({ hammerOff: true })))).toEqual({ off: true, text: 'Hammer 5 ft is not on this bill' });
        expect(hammerLineText(rates, {}, computeBillTotals(rates, bill()))).toBeNull();
        expect(hammerLineText(on, {}, computeBillTotals(on, bill({ totalDepth: 0 })))).toBeNull();
        const x = hammerExample(on); expect(x.total).toBe(b.drillingCost); expect([x.depth, x.ft]).toEqual([500, 5]);
    });
});
