import { describe, it, expect } from 'vitest';
import { shortMeter, emptyLead } from '../src/features/work/meterShort.js';
import { waitingBefore, shareHours } from '../src/features/work/shareHours.js';
import { usualFeet, feetPerMm, feetLeft, suggestBit } from '../src/features/work/bitPick.js';

const val = (t, s) => shortMeter(t, s).value;
describe('hour meter: the last 2 digits', () => {
    it('goes up from the reading before', () => {
        expect(shortMeter('94', 1288)).toEqual({ value: '1294', lead: '1,2', going: false });
        expect(shortMeter('06', 1288)).toEqual({ value: '1306', lead: '1,3', going: false });
        expect(val('88', 1288)).toBe('1288');
        expect(val('9', 1288)).toBe('1289');
        expect(val('0', 1288)).toBe('1290');
        expect(val('94.5', 1288)).toBe('1294.5');
        expect(val('02', 1299)).toBe('1302');
        expect(shortMeter('52', 12345)).toEqual({ value: '12352', lead: '12,3', going: false });
        expect(val('10', 99998)).toBe('100010');
    });
    it('half hours before', () => {
        expect(shortMeter('88', '1288.5').going).toBe(true);
        expect(val('88.7', '1288.5')).toBe('1288.7');
        expect(val('88.2', '1288.5')).toBe('1388.2');
    });
    it('the whole number still works', () => {
        expect(shortMeter('1294', 1288)).toEqual({ value: '1294', lead: '', going: false });
        expect(shortMeter('129', 1288)).toEqual({ value: '129', lead: '', going: true });
        expect(shortMeter('1240', 1288)).toEqual({ value: '1240', lead: '', going: false });
        expect(val('12940', 1288)).toBe('12940');
    });
    it('a small meter, or none before', () => {
        expect(val('52', 45)).toBe('52');
        expect(val('104', 98)).toBe('104');
        expect(val('04', 98)).toBe('104');
        expect(val('94', '')).toBe('94');
        expect(val('94', null)).toBe('94');
        expect(val('', 1288)).toBe('');
        expect(emptyLead(1288)).toBe('1,2');
        expect(emptyLead(1288.5)).toBe('1,2');
        expect(emptyLead(45)).toBe('');
        expect(emptyLead('')).toBe('');
    });
});

const bill = (id, day, ft, work = null, extra = {}) => ({ id, billDate: day, createdAt: `${day}T10:00:00Z`, rigId: 'r1', snapshot: { docType: 'INVOICE', totalDepth: ft, drillingType: 'new' }, ...(work ? { work } : {}), ...extra });
describe('one reading for several bores', () => {
    const read = bill('a', '2026-12-28', 550, { compStart: 1282, compEnd: 1288 });
    const b = bill('b', '2026-12-29', 500); const c = bill('c', '2026-12-30', 450); const d = bill('d', '2026-12-31', 400);
    it('finds the ones without a reading, oldest first', () => {
        expect(waitingBefore([d, c, b, read], d).map((x) => x.id)).toEqual(['b', 'c']);
        expect(waitingBefore([d, c, b], d)).toEqual([]); // nothing was read before
        expect(waitingBefore([d, bill('x', '2026-12-30', 300, null, { rigId: 'r2' }), read], d)).toEqual([]);
        expect(waitingBefore([d, { ...c, work: { compEnd: null, operatorId: 'k' } }, read], d).map((x) => x.id)).toEqual(['c']);
        const many = Array.from({ length: 12 }, (_, i) => bill(`m${i}`, `2026-12-${String(10 + i)}`, 300));
        expect(waitingBefore([...many, d, bill('z', '2026-12-01', 300, { compEnd: 1000 })], d)).toEqual([]);
    });
    it('shares by feet, and ends at the reading', () => {
        const r = shareHours([b, c, d], 1288, 1306);
        expect(r.map((x) => x.hours)).toEqual([6.7, 6, 5.3]);
        expect(r.map((x) => x.perHr)).toEqual([75, 75, 75]);
        expect(r[0].start).toBe(1288); expect(r[1].start).toBe(r[0].end); expect(r.at(-1).end).toBe(1306);
        expect(shareHours([b, c], 1288, 1200)).toEqual([]);
        expect(shareHours([b, c], '', 1300)).toEqual([]);
    });
    it('a re-bore with no new feet gets no hours', () => {
        const old = bill('o', '2026-12-30', 300); old.snapshot = { docType: 'INVOICE', totalDepth: 300, oldBoreDepth: 300, drillingType: 'repair' };
        const r = shareHours([b, old], 1288, 1294);
        expect(r.map((x) => x.hours)).toEqual([6, 0]);
        expect(r[1].end).toBe(1294);
    });
});

describe('which bit', () => {
    it('feet left: from its own bores, else half a mm for each usual bore', () => {
        expect(usualFeet([])).toBe(500);
        expect(usualFeet([600, 400, 450])).toBe(450);
        expect(feetPerMm([], { usual: 450 })).toBe(900);
        const pts = [{ ft: 500, mm: 165 }, { ft: 500, mm: 164.5 }, { ft: 400, mm: 163 }];
        expect(feetPerMm(pts, { newMm: 165 })).toBe(500); // 1,000 ft for 2 mm
        expect(feetLeft(163, { warnMm: 160, perMm: 640 })).toBe(1900);
        expect(feetLeft(159, { warnMm: 160, perMm: 640 })).toBe(0);
        expect(feetLeft('', { warnMm: 160, perMm: 640 })).toBeNull();
    });
    it('the one with the least feet that is still enough', () => {
        const r = suggestBit([{ id: 'new', mm: 165, left: 3200 }, { id: 'small', mm: 160.5, left: 300 }, { id: 'mid', mm: 163, left: 1900 }], 450);
        expect(r.map((x) => x.id)).toEqual(['mid', 'new', 'small']);
        expect(r.map((x) => x.best)).toEqual([true, false, false]);
        expect(r[2].why).toBe('Too little for 450 ft. Good for a short bore');
    });
    it('none is enough: the one with the most, and says so', () => {
        const r = suggestBit([{ id: 'a', mm: 160.5, left: 300 }, { id: 'b', mm: 160, left: 0 }], 450);
        expect(r.map((x) => [x.id, x.best])).toEqual([['a', true], ['b', false]]);
        expect(r[0].why).toMatch(/take one more bit/); expect(r[1].why).toBe('At your warning size');
        expect(suggestBit([], 450)).toEqual([]);
    });
    it('a bore without a size after the last measuring tells nothing about the wear', () => {
        expect(feetPerMm([{ mm: 165, ft: 600 }, { mm: 163, ft: 500 }, { mm: null, ft: 400 }])).toBe(300);
        expect(feetPerMm([{ mm: null, ft: 200 }, { mm: 163, ft: 500 }, { mm: null, ft: 400 }], { newMm: 164, usual: 450 })).toBe(900); // 200 ft: too little to say
    });
    it('"88." after 1,288.5: the ".7" is still coming, no jump of 100 hours', () => {
        expect(shortMeter('88.', 1288.5)).toMatchObject({ value: '1288.', going: true });
        expect(shortMeter('88.7', 1288.5)).toMatchObject({ value: '1288.7', going: false });
        expect(shortMeter('89.', 1288.5)).toMatchObject({ value: '1289.', going: false });
    });
});
