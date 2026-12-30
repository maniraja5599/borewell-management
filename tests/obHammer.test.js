// The OB hammer on its own (owner, 30 Dec 2026): it gets the casing pipe feet of each bore, the hammer and the bit get what is
// below; all old bills are counted again the same way.
import { describe, it, expect } from 'vitest';
import { boreRuns, casingFeet } from '../src/core/bores.js';
import { boreSegments, toolUsage } from '../src/features/work/workMath.js';
import { billFeet, brandStats, feetBills, lifeInfo, toolFeet } from '../src/features/tools/toolLife.js';
import { addFeetFix } from '../src/features/tools/toolAdjust.js';
import { aKind, artOf, chipName, isKind, kindOf, knownBrands, shortName, toolLimits } from '../src/features/tools/toolsMath.js';
import { billText, purchaseBills } from '../src/features/dealers/dealerMath.js';
import { toolText, workLines } from '../src/admin/billPaper.js';

const snap = (depth, x = {}) => ({ docType: 'INVOICE', totalDepth: depth, ...x });
const bill = (id, day, s, x = {}) => ({ id, billNo: `SM-${id}`, billDate: day, createdAt: `${day}T10:00:00Z`, rigId: 'r1', snapshot: s, ...x });
const run = { id: 'h', tool: 'hammer', size: '6.5', brand: 'Atlas', status: 'active', purchasedOn: '2026-12-01', rigId: 'r1' };
const ob = { id: 'o', tool: 'hammer', size: '9', brand: 'Mission', status: 'active', purchasedOn: '2026-12-01', rigId: 'r1' };
const bit = { id: 'b', tool: 'bit', size: '6.5', code: 'KB-1', status: 'active', purchasedOn: '2026-12-01', rigId: 'r1' };
const all = [run, ob, bit];
const feet = (bills, tools = all) => { const f = toolFeet(tools, bills); return [f.o?.feet, f.h?.feet, f.b?.feet]; };

describe('the five rows of the table the owner saw', () => {
    it.each([
        ['500 ft, casing 100', snap(500, { pvc7Length: 100 }), 100, 400],
        ['800 ft, casing 60', snap(800, { pvc10Length: 60 }), 60, 740],
        ['300 ft, no casing pipe', snap(300), 0, 300],
        ['re-bore 300 to 600 ft', snap(600, { drillingType: 'repair', oldBoreDepth: 300, pvc7Length: 80 }), 0, 300],
        ['3 bores of 200 ft, 40 ft casing each', snap(600, { bores: [1, 2, 3].map(() => ({ totalDepth: 200, pvc7Length: 40 })) }), 120, 480]
    ])('%s', (_, s, forOb, rest) => {
        expect(feet([bill('1', '2026-12-10', s)])).toEqual([forOb, rest, rest]);
        // the same when they were picked in the work details
        expect(feet([bill('1', '2026-12-10', s, { work: { hammerId: 'h', obHammerId: 'o', bits: [{ toolId: 'b', mm: 164 }] } })])).toEqual([forOb, rest, rest]);
    });
});

describe('the casing of a bore', () => {
    it('is the deepest pipe, never the sum and never more than the bore', () => {
        expect(casingFeet(snap(500, { pvc5Length: 40, pvc7Length: 100, pvc10Length: 20 }))).toBe(100);
        expect(casingFeet(snap(80, { pvc7Length: 100 }))).toBe(80);
        expect(casingFeet({})).toBe(0);
        expect(casingFeet(undefined)).toBe(0);
        expect(casingFeet(snap(500, { pvc7Length: 'x' }))).toBe(0);
    });
    it('each bore of a bill has its own, from its own first foot', () => {
        const s = snap(500, { bores: [{ totalDepth: 200, pvc7Length: 40 }, { totalDepth: 300 }] });
        expect(boreRuns(s)).toEqual([{ at: 0, casing: 40, from: 40, to: 200 }, { at: 200, casing: 0, from: 200, to: 500 }]);
    });
    it('a bill given to a hired rig, a quotation and a deleted bill count nothing', () => {
        const s = snap(500, { pvc7Length: 100 });
        expect(['9', '6.5'].map((z) => billFeet(bill('1', '2026-12-10', { ...s, docType: 'QUOTATION' }), z))).toEqual([0, 0]);
        expect(['9', '6.5'].map((z) => billFeet(bill('1', '2026-12-10', s, { deleted: true }), z))).toEqual([0, 0]);
    });
    it('casing typed in old work details counts when the bill has no pipe', () => {
        const w = { hammerId: 'h', obHammerId: 'o', obFeet: 60, bits: [] };
        expect(feet([bill('1', '2026-12-10', snap(500), { work: w })]).slice(0, 2)).toEqual([60, 440]);
        expect(feet([bill('1', '2026-12-10', snap(500, { pvc7Length: 100 }), { work: w })]).slice(0, 2)).toEqual([100, 400]); // the bill says it better
    });
});

describe('changed in the middle of the bore', () => {
    it('each hammer and bit gets its own part, the casing is nobody’s but the OB hammer’s', () => {
        const w = { hammerId: 'h', hammer2Id: 'h2', hammerChangeFt: 300, obHammerId: 'o', bits: [{ toolId: 'b', mm: 164 }, { toolId: 'b2', mm: 165, atFt: 400 }] };
        const b = bill('1', '2026-12-10', snap(620, { pvc7Length: 100 }), { work: w });
        expect(boreSegments(b).map((x) => [x.toolId, x.from, x.to, x.ft, x.ob === true])).toEqual([
            ['o', 0, 100, 100, true], ['h', 100, 300, 200, false], ['h2', 300, 620, 320, false], ['b', 100, 400, 300, false], ['b2', 400, 620, 220, false]]);
        const u = toolUsage([b]);
        expect(['o', 'h', 'h2', 'b', 'b2'].map((id) => u[id].feet)).toEqual([100, 200, 320, 300, 220]);
    });
});

describe('where the feet come from', () => {
    const bills = [bill('1', '2026-12-05', snap(500, { pvc7Length: 100 })), bill('3', '2026-12-20', snap(620, { pvc7Length: 100 })), bill('2', '2026-12-12', snap(800, { pvc7Length: 100 })), bill('4', '2026-12-21', snap(300)), bill('0', '2026-11-20', snap(900, { pvc7Length: 90 }))];
    it('newest bill first, and the rows add up to the number on top', () => {
        const rows = (t) => feetBills(t, all, bills).map((x) => [x.bill.id, x.ft]);
        expect(rows(ob)).toEqual([['3', 100], ['2', 100], ['1', 100]]); // no casing = no row; before it was bought = no row
        expect(rows(run)).toEqual([['4', 300], ['3', 520], ['2', 700], ['1', 400]]);
        for (const t of all) expect(rows(t).reduce((n, x) => n + x[1], 0)).toBe(toolFeet(all, bills)[t.id].feet);
    });
    it('put right by hand before 30 Dec 2026: the number typed then stays, new bills count without the casing', () => {
        const old = { ...run, feetFix: [{ ft: 1000, at: '2026-12-13T00:00:00Z' }] };
        const f = toolFeet([old, ob, bit], bills);
        expect(f.h.feet).toBe(1000 + 500 + 800 + 520 + 300); // the two bills before that day whole, the later ones below the casing
        expect(f.b.feet).toBe(400 + 700 + 520 + 300);
        expect(f.o.feet).toBe(300);
    });
    it('put right today: exactly the number typed, for all three', () => {
        for (const t of all) {
            const now = toolFeet(all, bills)[t.id].feet;
            const fixed = addFeetFix(t, { was: now, real: 5000, why: 'Old one' }, new Date('2026-12-30T12:00:00Z')).tool;
            expect(toolFeet(all.map((x) => (x.id === t.id ? fixed : x)), bills)[t.id].feet, t.id).toBe(5000);
        }
    });
});

describe('names, kinds and the shop bill', () => {
    it('three kinds, each with its own word and picture', () => {
        expect([bit, run, ob].map(kindOf)).toEqual(['bit', 'hammer', 'ob']);
        expect([bit, run, ob].map(artOf)).toEqual(['drill', 'hammer', 'ob-hammer']);
        expect([isKind(run, 'ob'), isKind(ob, 'ob'), isKind(null, 'ob'), isKind({ tool: 'hammer' }, 'hammer')]).toEqual([false, true, false, true]);
        expect(['bit', 'hammer', 'ob'].map(aKind)).toEqual(['a bit', 'a hammer', 'an OB hammer']);
        expect([shortName(ob), chipName(ob), shortName({ ...ob, brand: '' }), shortName({ ...run, code: '7' })]).toEqual(['Mission', 'OB hammer Mission', 'OB hammer', 'Atlas No. 7']);
        expect([knownBrands(all, 'ob'), knownBrands(all, 'hammer')]).toEqual([['Mission', 'Atlas'], ['Atlas']]); // an OB hammer: its own brands first, then the other hammers'
    });
    it('its life is 15,000 ft, or what the owner typed', () => {
        const f = { o: { feet: 300, bores: 3 }, h: { feet: 1620, bores: 3 } };
        expect([lifeInfo(ob, all, f, toolLimits({})), lifeInfo(run, all, f, toolLimits({}))].map((x) => [x.used, x.life, x.left, x.pct])).toEqual([[300, 15000, 14700, 2], [1620, 10000, 8380, 16]]);
        expect(lifeInfo(ob, all, f, toolLimits({ hammerWarnFt: { 9: 200 } })).warn).toBe(true);
    });
    it('the brands are ranked for each kind alone', () => {
        const done = [{ ...ob, id: 'o1', status: 'finished', price: 30000 }, { ...run, id: 'h1', status: 'finished', price: 40000 }];
        const f = { o1: { feet: 9000, bores: 90 }, h1: { feet: 8000, bores: 20 } };
        expect([brandStats(done, f, 'ob'), brandStats(done, f, 'hammer')].map((l) => l.map((x) => x.brand))).toEqual([['Mission'], ['Atlas']]);
    });
    it('the shop bill says what was bought', () => {
        const buy = (t) => ({ ...t, from: 'Balaji Traders', buyId: 'x', price: 1000 });
        expect(billText(purchaseBills({ tools: [buy(ob), buy({ ...ob, id: 'o2' }), buy(run)] })[0])).toBe('2 OB hammers, 1 hammer');
    });
    it('the paper of the super admin has the OB hammer on its own line', () => {
        const b = bill('1', '2026-12-10', snap(620, { pvc7Length: 100 }), { work: { hammerId: 'h', obHammerId: 'o', bits: [{ toolId: 'b', mm: 164 }] } });
        const l = Object.fromEntries(workLines(b, { tools: { h: run, o: ob, b: bit } }));
        expect([l.Hammer, l['OB hammer'], l.Bit]).toEqual(['Atlas · 100 to 620 ft', 'Mission · 0 to 100 ft', 'KB-1 · 164 mm · 100 to 620 ft']);
        expect(toolText(null)).toBe('Removed tool');
    });
});

describe('many bills', () => {
    it('50,000 bills and 40 tools stay quick', () => {
        const bills = Array.from({ length: 50000 }, (_, i) => bill(String(i), `2026-12-${String(1 + (i % 28)).padStart(2, '0')}`, snap(300 + (i % 700), { pvc7Length: i % 120 }), i % 3 ? {} : { work: { hammerId: 'h', obHammerId: 'o', bits: [{ toolId: 'b', mm: 164 }] } }));
        const tools = Array.from({ length: 40 }, (_, i) => ({ ...all[i % 3], id: i < 3 ? all[i].id : `t${i}`, rigId: 'r1' }));
        const t0 = performance.now(); const f = toolFeet(tools, bills); const ms = performance.now() - t0;
        expect(f.o.feet).toBeGreaterThan(0);
        expect(ms).toBeLessThan(1500);
    });
});
