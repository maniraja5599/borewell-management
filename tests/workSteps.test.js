// Work details steps, gate and compressor page (owner 20 Dec 2026, picks 1A–5).
import { describe, it, expect, afterEach, vi } from 'vitest';
import { cleanWork, avgSpeed, meterText, boresLeft, operatorStats } from '../src/features/work/workMath.js';
import { gateOn, skipWho, maySkip, gateBill, SKIP_PROBLEMS, neverFilled, notForMe, pendingGate } from '../src/features/work/workGate.js';
import { compressorAlerts } from '../src/features/units/compressorPage.js';
import { DIESEL_PER_HR, dieselFor } from '../src/features/stock/dieselRate.js';
import { makeVehicle, setService, servicesOf } from '../src/features/units/unitMath.js';

const final = (id, createdAt, extra = {}) => ({ id, billNo: id, createdAt, snapshot: { docType: 'INVOICE', totalDepth: 400 }, ...extra });

describe('gate settings (owner picks 3 + 4)', () => {
    it('on by default; the owner turns it off', () => {
        expect(gateOn({})).toBe(true);
        expect(gateOn(undefined)).toBe(true);
        expect(gateOn({ workGate: false })).toBe(false);
        expect(gateOn({ workGate: true })).toBe(true);
    });
    it('who may skip: owner only by default, all, or nobody', () => {
        expect(skipWho({})).toBe('owner');
        expect(skipWho({ workSkip: 'odd' })).toBe('owner');
        expect(maySkip({}, true)).toBe(true);
        expect(maySkip({}, false)).toBe(false);
        expect(maySkip({ workSkip: 'all' }, false)).toBe(true);
        expect(maySkip({ workSkip: 'none' }, true)).toBe(false);
    });
    it('says what goes wrong when skipped', () => {
        expect(SKIP_PROBLEMS.length).toBeGreaterThanOrEqual(3);
        expect(SKIP_PROBLEMS.join(' ')).toMatch(/Compressor/);
    });
});

describe('gateBill', () => {
    const from = '2026-12-20T00:00:00.000Z';
    it('the last Final Bill without work details stops the next bill', () => {
        const bills = [final('1', '2026-12-20T05:00:00Z', { work: { compEnd: 10 } }), final('2', '2026-12-20T09:00:00Z')];
        expect(gateBill(bills, { from })?.id).toBe('2');
    });
    it('last bill has work details: no gate (an older one without does not stop)', () => {
        const bills = [final('1', '2026-12-20T05:00:00Z'), final('2', '2026-12-20T09:00:00Z', { work: { compEnd: 10 } })];
        expect(gateBill(bills, { from })).toBe(null);
    });
    it('bills made before the feature, skipped bills, quotations and deleted bills never stop', () => {
        expect(gateBill([final('1', '2026-12-19T09:00:00Z')], { from })).toBe(null);
        expect(gateBill([final('1', '2026-12-20T09:00:00Z')], { from, skipped: ['1'] })).toBe(null);
        expect(gateBill([{ ...final('1', '2026-12-20T09:00:00Z'), snapshot: { docType: 'QUOTATION' } }], { from })).toBe(null);
        expect(gateBill([final('1', '2026-12-20T09:00:00Z', { deleted: true })], { from })).toBe(null);
        expect(gateBill([], { from })).toBe(null);
    });
    it('only bills on this rig count', () => {
        const bills = [final('1', '2026-12-20T09:00:00Z', { rigId: 'B' }), final('2', '2026-12-20T05:00:00Z', { rigId: 'A', work: { compEnd: 1 } })];
        expect(gateBill(bills, { from, onRig: (b) => b.rigId === 'A' })).toBe(null);
        expect(gateBill(bills, { from, onRig: (b) => b.rigId === 'B' })?.id).toBe('1');
    });
});

describe('asked once, never forced (owner, 25 Dec 2026)', () => {
    const phone = (kv) => vi.stubGlobal('localStorage', { getItem: (k) => kv[k] ?? null, setItem: (k, v) => { kv[k] = String(v); }, removeItem: (k) => { delete kv[k]; } });
    afterEach(() => vi.unstubAllGlobals());
    const FROM = { drillrig_workgate_from: '2026-12-20T00:00:00.000Z' };
    const fresh = [final('1', '2026-12-20T09:00:00Z')];
    const used = [final('0', '2026-12-20T05:00:00Z', { work: { compEnd: 10 } }), ...fresh];
    it('nobody filled any: deleted bills do not count', () => {
        expect(neverFilled(fresh)).toBe(true);
        expect(neverFilled(used)).toBe(false);
        expect(neverFilled([final('1', '2026-12-20T09:00:00Z', { deleted: true, work: { compEnd: 1 } })])).toBe(true);
        expect(neverFilled(null)).toBe(true);
    });
    it('the first new bill asks; after any answer it never stops one, until they filled one bill', () => {
        phone({ ...FROM });
        expect(pendingGate({ brand: {}, history: fresh })?.id).toBe('1');
        for (const said of ['yes', 'no', 'later']) {
            phone({ ...FROM, drillrig_work_intro: said });
            expect(pendingGate({ brand: {}, history: fresh })).toBe(null);
            expect(pendingGate({ brand: {}, history: used })?.id).toBe('1');
        }
    });
    it('the owner switched the rule on: it stops from the first bill; off: never', () => {
        phone({ ...FROM, drillrig_work_intro: 'no' });
        expect(pendingGate({ brand: { workGate: true }, history: fresh })?.id).toBe('1');
        expect(pendingGate({ brand: { workGate: false }, history: used })).toBe(null);
    });
    it('Not for me: no reminder either; whoever filled some keeps it', () => {
        phone({ ...FROM, drillrig_work_intro: 'no' });
        expect(notForMe({ brand: {}, history: fresh })).toBe(true);
        expect(notForMe({ brand: {}, history: used })).toBe(false);
        phone({ ...FROM, drillrig_work_intro: 'later' });
        expect(notForMe({ brand: {}, history: fresh })).toBe(false);
        expect(notForMe({ brand: { workGate: false }, history: fresh })).toBe(true);
    });
});

describe('what each operator drilled (owner, 25 Dec 2026)', () => {
    const b = (id, day, ft, op, hrs, extra = {}, snap = {}) => ({ id, billDate: day, snapshot: { docType: 'INVOICE', totalDepth: ft, ...snap }, work: { operatorId: op, helperIds: ['h1'], compStart: 100, compEnd: hrs === null ? null : 100 + hrs }, ...extra });
    const list = [b('1', '2026-12-01', 600, 'a', 6), b('2', '2026-12-05', 400, 'a', 4), b('3', '2026-12-06', 300, 'b', 5), b('4', '2026-11-30', 900, 'a', 9)];
    it('feet, bores, hours and the average of a month; helpers get none', () => {
        const s = operatorStats(list, { month: '2026-12' });
        expect([...s.keys()]).toEqual(['a', 'b']);
        expect(s.get('a')).toEqual({ bores: 2, feet: 1000, hours: 10, perHr: 100, days: 2, ids: ['1', '2'] });
        expect(s.get('b').perHr).toBe(60);
        expect(operatorStats(list).get('a').feet).toBe(1900);
        expect(operatorStats(list, { month: '2026-12', exceptId: '1' }).get('a').feet).toBe(400);
    });
    it('a bore without the hour meter counts its feet, not the average', () => {
        const s = operatorStats([b('1', '2026-12-01', 600, 'a', 6), b('2', '2026-12-02', 500, 'a', null)]).get('a');
        expect([s.feet, s.hours, s.perHr]).toEqual([1100, 6, 100]);
        expect(operatorStats([b('2', '2026-12-02', 500, 'a', null)]).get('a').perHr).toBe(null);
    });
    it('re-bore: new feet only; deleted bills and bills without an operator do not count; old second operator does', () => {
        expect(operatorStats([b('1', '2026-12-01', 600, 'a', 2, {}, { drillingType: 'repair', oldBoreDepth: 400 })]).get('a').feet).toBe(200);
        expect(operatorStats([b('1', '2026-12-01', 600, 'a', 6, { deleted: true }), b('2', '2026-12-01', 600, '', 6), { id: '3' }, null]).size).toBe(0);
        const two = b('1', '2026-12-01', 600, 'a', 6); two.work.operator2Id = 'c';
        expect(operatorStats([two]).get('c')).toMatchObject({ bores: 1, feet: 300, hours: 3, perHr: 100 }); // half each (owner, 30 Dec 2026)
        const odd = b('1', '2026-12-01', 601, 'a', 6); odd.work.operator2Id = 'c';
        expect([operatorStats([odd]).get('a').feet, operatorStats([odd]).get('c').feet]).toEqual([301, 300]);
        expect(operatorStats(null).size).toBe(0);
    });
});

describe('hour meter box', () => {
    it('digits and one decimal; a copied reading is fine', () => {
        expect(meterText('4,188.55')).toBe('4188.5');
        expect(meterText('4188.')).toBe('4188.');
        expect(meterText('.5')).toBe('0.5');
        expect(meterText('0042')).toBe('42');
        expect(meterText('0')).toBe('0');
        expect(meterText('12.3.4')).toBe('12.3');
        expect(meterText('abc')).toBe('');
        expect(meterText(null)).toBe('');
        expect(meterText('123456789')).toBe('1234567');
    });
});

describe('how many more bores a bit is good for', () => {
    const at = (...x) => x.map(([ft, mm]) => ({ ft, mm }));
    it('from its own bores only: 2,000 ft took 2 mm, 3 mm left = 3,000 ft = 6 bores of 500 ft', () => {
        expect(boresLeft(at([500, 164.5], [500, 164], [500, 163.5], [500, 163]), { newMm: 165, warnMm: 160 })).toBe(6);
    });
    it('bought used (no new size): counted from its first measured size', () => {
        expect(boresLeft(at([500, 164], [500, 163], [500, 162]), { warnMm: 160 })).toBe(2);
    });
    it('says nothing when it does not know: no size, too little drilled, no wear, past the size, too far', () => {
        expect(boresLeft([], { newMm: 165, warnMm: 160 })).toBe(null);
        expect(boresLeft(undefined, { newMm: 165, warnMm: 160 })).toBe(null);
        expect(boresLeft(at([500, null]), { newMm: 165, warnMm: 160 })).toBe(null);
        expect(boresLeft(at([300, 163]), { newMm: 165, warnMm: 160 })).toBe(null);
        expect(boresLeft(at([500, 165]), { newMm: 165, warnMm: 160 })).toBe(null);
        expect(boresLeft(at([500, 160]), { newMm: 165, warnMm: 160 })).toBe(null);
        expect(boresLeft(at([5000, 164]), { newMm: 165, warnMm: 140 })).toBe(null);
    });
});

describe('team (owner pick 5)', () => {
    it('cleanWork keeps helpers, never the operator twice', () => {
        const w = cleanWork({ operatorId: 'a', helperIds: ['b', 'a', 'b', 'c', ''] });
        expect(w.operatorId).toBe('a');
        expect(w.helperIds).toEqual(['b', 'c']);
    });
    it('helpers alone are still work details', () => {
        expect(cleanWork({ helperIds: ['b'] })?.helperIds).toEqual(['b']);
    });
});

describe('avgSpeed', () => {
    const bore = (id, ft, a, b, rigId = 'A') => ({ id, rigId, snapshot: { totalDepth: ft }, work: { compStart: a, compEnd: b } });
    it('needs 2 bores; feet over hours; skips this bill and other rigs', () => {
        expect(avgSpeed([bore('1', 400, 0, 4)])).toBe(null);
        const bills = [bore('1', 400, 0, 4), bore('2', 600, 4, 8), bore('3', 900, 8, 9), bore('4', 100, 0, 1, 'B')];
        expect(avgSpeed(bills, { rig: 'A', exceptId: '3' })).toBe(125);
    });
});

describe('compressor page', () => {
    const NOW = new Date('2026-12-20T10:00:00+05:30');
    it('diesel per hour is 62 until changed', () => {
        expect(DIESEL_PER_HR).toBe(62);
        expect(dieselFor(5.5, { perHr: 62, rupees: 91 })).toEqual({ litres: 341, amount: 31031 });
        expect(dieselFor(5.5, { perHr: 55, rupees: null })).toEqual({ litres: 303, amount: null });
    });
    it('3 service items: air filter 250, oil 500, separator 1000 hrs', () => {
        const v = makeVehicle({ rigId: 'A', type: 'compressor', hrs: 100 }, { now: NOW }).vehicle;
        expect(servicesOf(v).map((x) => [x.key, x.every])).toEqual([['air', 250], ['oil', 500], ['separator', 1000]]);
    });
    it('alerts: over first, then soon; ok and not-added are quiet', () => {
        let v = makeVehicle({ rigId: 'A', type: 'compressor', hrs: 1000 }, { now: NOW }).vehicle;
        const last = { air: 740, oil: 520, separator: null };
        v = setService(v, { on: true, items: servicesOf(v).map((x) => ({ ...x, lastAt: last[x.key] ?? null })) }, { now: NOW }).vehicle;
        const a = compressorAlerts(v);
        expect(a.map((x) => [x.item.key, x.state])).toEqual([['air', 'over'], ['oil', 'soon']]);
        expect(a[0].text).toMatch(/Air filter 10 hrs over/);
        expect(compressorAlerts(null)).toEqual([]);
    });
});
