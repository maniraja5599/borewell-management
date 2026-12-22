// Work details steps, gate and compressor page (owner 20 Dec 2026, picks 1A–5).
import { describe, it, expect } from 'vitest';
import { cleanWork, avgSpeed, teamPresent } from '../src/features/work/workMath.js';
import { gateOn, skipWho, maySkip, gateBill, SKIP_PROBLEMS } from '../src/features/work/workGate.js';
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

describe('team (owner pick 5)', () => {
    it('cleanWork keeps helpers, never the operator twice', () => {
        const w = cleanWork({ operatorId: 'a', helperIds: ['b', 'a', 'b', 'c', ''] });
        expect(w.operatorId).toBe('a');
        expect(w.helperIds).toEqual(['b', 'c']);
    });
    it('helpers alone are still work details', () => {
        expect(cleanWork({ helperIds: ['b'] })?.helperIds).toEqual(['b']);
    });
    it('teamPresent: people not marked that day and not left', () => {
        const workers = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C', status: 'left' }];
        const att = [{ workerId: 'b', date: '2026-12-20', status: 'absent' }, { workerId: 'a', date: '2026-12-19', status: 'present' }];
        expect(teamPresent(workers, att, ['a', 'b', 'c', 'a'], '2026-12-20').map((w) => w.id)).toEqual(['a']);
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
