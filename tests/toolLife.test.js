import { describe, it, expect } from 'vitest';
import { billFeet, toolFeet, lifeInfo, brandStats } from '../src/features/tools/toolLife.js';
import { toolLimits } from '../src/features/tools/toolsMath.js';

const bill = (day, depth, extra = {}) => ({ billDate: day, rigId: extra.rigId || 'r1', snapshot: { docType: 'INVOICE', totalDepth: depth, pvc7Length: extra.p7 || 0, oldBoreDepth: extra.old || 0, drillingType: extra.old ? 'repair' : 'new' } });
const L = toolLimits({});

describe('bits & hammers life (A: feet from bills)', () => {
    it('new feet per bill: re-bore counts only below the old depth; 9″ OB counts casing; quotation 0', () => {
        expect(billFeet(bill('2026-12-01', 500))).toBe(500);
        expect(billFeet(bill('2026-12-01', 500, { old: 300 }))).toBe(200);
        expect(billFeet(bill('2026-12-01', 500, { p7: 80 }), '9')).toBe(80);
        expect(billFeet({ billDate: '2026-12-01', snapshot: { docType: 'QUOTATION', totalDepth: 500 } })).toBe(0);
        expect(billFeet({ ...bill('2026-12-01', 500), deleted: true })).toBe(0);
    });
    it('counts bills of its rig from bought day until finished', () => {
        const tools = [
            { id: 'h1', tool: 'hammer', size: '6.5', brand: 'Mission', rigId: 'r1', status: 'active', purchasedOn: '2026-11-01', price: 38000 },
            { id: 'b1', tool: 'bit', size: '6.5', brand: 'Numa', rigId: 'r1', status: 'finished', purchasedOn: '2026-11-01', finishedOn: '2026-11-20', price: 9500 }
        ];
        const bills = [bill('2026-10-30', 400), bill('2026-11-05', 600), bill('2026-11-25', 700), bill('2026-11-26', 900, { rigId: 'r2' })];
        const f = toolFeet(tools, bills, { sameRig: (b, t) => b.rigId === t.rigId });
        expect(f.h1).toEqual({ feet: 1300, bores: 2 });
        expect(f.b1).toEqual({ feet: 600, bores: 1 });
        const x = lifeInfo(tools[0], tools, f, L);
        expect([x.life, x.pct, x.left, x.warn]).toEqual([10000, 13, 8700, false]);
        expect(lifeInfo(tools[1], tools, f, L).perFt).toBeCloseTo(15.83, 2);
    });
    it('hammer life = the owner’s feet (10,000 ft, owner 19 Dec 2026), warn only when past it; brand compare cheapest per foot first', () => {
        const tools = [
            { id: 'a', tool: 'hammer', size: '6.5', brand: 'Mission', status: 'finished', price: 36000 },
            { id: 'b', tool: 'hammer', size: '6.5', brand: 'mission', status: 'sold', price: 40000 },
            { id: 'c', tool: 'hammer', size: '6.5', brand: 'Numa', status: 'finished', price: 30000 },
            { id: 'd', tool: 'hammer', size: '6.5', brand: 'Mission', status: 'active', price: 38000 }
        ];
        const f = { a: { feet: 10000 }, b: { feet: 12000 }, c: { feet: 6000 }, d: { feet: 9500, bores: 20 } };
        const x = lifeInfo(tools[3], tools, f, L);
        expect([x.life, x.learned, x.pct, x.warn]).toEqual([10000, 0, 95, false]);
        expect(lifeInfo(tools[3], tools, { ...f, d: { feet: 10200 } }, L).warn).toBe(true);
        // a bit never warns by feet (only by its size)
        expect(lifeInfo({ id: 'k', tool: 'bit', status: 'active' }, [], { k: { feet: 99999 } }, L).warn).toBe(false);
        expect(brandStats(tools, f, 'hammer', '6.5')).toEqual([{ brand: 'Mission', n: 2, avgFt: 11000, perFt: 3.45 }, { brand: 'Numa', n: 1, avgFt: 6000, perFt: 5 }]);
    });
});

describe('work details say which bit and hammer drilled (owner, 23 Dec 2026)', () => {
    const w = (b, work) => ({ ...b, work });
    const T = [
        { id: 'k1', tool: 'bit', rigId: 'r1', status: 'active', purchasedOn: '2026-12-01' }, { id: 'k2', tool: 'bit', rigId: 'r1', status: 'active', purchasedOn: '2026-12-10' },
        { id: 'h1', tool: 'hammer', size: '6.5', rigId: 'r1', status: 'active' }, { id: 'h2', tool: 'hammer', size: '6.5', rigId: 'r1', status: 'active' }
    ];
    it('only the picked ones get the feet; a changed bit from its depth; no work details = as before', () => {
        const bills = [w(bill('2026-12-05', 500), { bits: [{ toolId: 'k1' }, { toolId: 'k2', atFt: 300 }], hammerId: 'h1' }), w(bill('2026-12-06', 400), { bits: [{ toolId: 'k2' }], hammerId: 'h1', hammer2Id: 'h2', hammerChangeFt: 100 })];
        const f = toolFeet(T, bills);
        expect(f).toEqual({ k1: { feet: 300, bores: 1 }, k2: { feet: 600, bores: 2 }, h1: { feet: 600, bores: 2 }, h2: { feet: 300, bores: 1 } });
        expect(toolFeet(T, [bill('2026-12-11', 200)])).toEqual({ k1: { feet: 200, bores: 1 }, k2: { feet: 200, bores: 1 }, h1: { feet: 200, bores: 1 }, h2: { feet: 200, bores: 1 } });
        expect(toolFeet(T, bills, { from: '2026-12-06' }).k1.feet).toBe(0);
        // the operator only: the bit is not known, so it counts as before
        expect(toolFeet(T, [w(bill('2026-12-11', 200), { operatorId: 'o', bits: [] })]).k1.feet).toBe(200);
    });
});
