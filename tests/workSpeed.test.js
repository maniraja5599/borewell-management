import { describe, it, expect } from 'vitest';
import { newDrillFeet, boreSpeed, closingBefore, hoursDoubt, lastWorkBefore } from '../src/features/work/workMath.js';

describe('feet per hour of new drilling (owner, 15 Dec 2026)', () => {
    it('new bore: total depth ÷ hours', () => {
        expect(newDrillFeet({ totalDepth: 600 })).toBe(600);
        expect(boreSpeed({ compStart: 1000, compEnd: 1006 }, { totalDepth: 600 })).toEqual({ hours: 6, newFt: 600, perHr: 100 });
    });
    it('re-bore: only the feet below the old bore', () => {
        const snap = { drillingType: 'repair', totalDepth: 500, oldBoreDepth: 300 };
        expect(newDrillFeet(snap)).toBe(200);
        expect(boreSpeed({ compStart: 10, compEnd: 14 }, snap).perHr).toBe(50);
    });
    it('re-bore with no new drilling: hours only, 0 ft/hr', () => {
        const snap = { drillingType: 'repair', totalDepth: 300, oldBoreDepth: 300 };
        expect(boreSpeed({ compStart: 10, compEnd: 12.5 }, snap)).toEqual({ hours: 2.5, newFt: 0, perHr: 0 });
    });
    it('no close reading / close below start: no speed', () => {
        expect(boreSpeed({ compStart: 10, compEnd: null }, { totalDepth: 600 }).hours).toBe(null);
        expect(boreSpeed({ compStart: 10, compEnd: 9 }, { totalDepth: 600 }).perHr).toBe(null);
    });
    it('decimals: 6.5 hrs for 600 ft = 92 ft/hr', () => {
        expect(boreSpeed({ compStart: 1248.5, compEnd: 1255 }, { totalDepth: 600 })).toEqual({ hours: 6.5, newFt: 600, perHr: 92 });
    });
});

describe('hours that cannot be right give no profit line (31 Dec 2026)', () => {
    const bore = (id, day, work, more = {}) => ({ id, billDate: day, createdAt: `${day}T10:00:00Z`, rigId: 'r1', snapshot: { totalDepth: 600 }, work, ...more });
    const last = bore('a', '2026-12-20', { compStart: 90, compEnd: 100 });
    const me = (a, b) => bore('z', '2026-12-28', { compStart: a, compEnd: b });
    it('the bore before has details: fine', () => { expect(hoursDoubt([last], me(100, 107))).toBe(null); expect(hoursDoubt([], me(100, 107))).toBe(null); });
    it('two bores between without details: their hours are in it', () => {
        const l = [last, bore('b', '2026-12-22', null), bore('c', '2026-12-24', {}), bore('d', '2026-12-25', null, { rigId: 'r2' }), bore('e', '2026-12-26', null, { deleted: true })];
        expect(hoursDoubt(l, me(100, 120))).toEqual({ bores: 2 });
        expect(hoursDoubt(l, me(112, 119))).toBe(null); // its own start was typed
        expect(hoursDoubt(l, me(100, 120), { counts: (b) => b.id !== 'b' })).toEqual({ bores: 1 });
    });
    it('more than a day, or faster than any rig: a wrong reading', () => { expect(hoursDoubt([last], me(100, 136))).toEqual({ hours: 36 }); expect(hoursDoubt([last], me(100, 101))).toEqual({ hours: 1 }); });
    it('no hours typed: nothing to doubt', () => { expect(hoursDoubt([last], bore('z', '2026-12-28', { compStart: null, compEnd: null }))).toBe(null); });
});

describe('start reading = the close of the bore before, same rig', () => {
    const bill = (id, day, rigId, work) => ({ id, billDate: day, createdAt: `${day}T10:00:00Z`, rigId, work });
    const bills = [
        bill('a', '2026-12-10', 'r1', { compEnd: 100, operatorId: 'w1' }),
        bill('b', '2026-12-12', 'r1', { compEnd: 106, operatorId: 'w2' }),
        bill('c', '2026-12-14', 'r2', { compEnd: 900 }),
        bill('d', '2026-12-16', 'r1', { compEnd: 120 })
    ];
    it('takes the latest close before this bill on its rig', () => {
        expect(closingBefore(bills, bill('x', '2026-12-15', 'r1'))).toBe(106);
        expect(lastWorkBefore(bills, bill('x', '2026-12-15', 'r1')).operatorId).toBe('w2');
    });
    it('filling an old bill late does not take a later reading', () => {
        expect(closingBefore(bills, bill('x', '2026-12-11', 'r1'))).toBe(100);
    });
    it('none before → null', () => {
        expect(closingBefore(bills, bill('x', '2026-12-01', 'r1'))).toBe(null);
    });
});
