import { describe, it, expect } from 'vitest';
import { addService, addSharpen, removeCare, feetSinceService, hammersDue, lastService } from '../src/features/tools/toolCare.js';
import { lastMm } from '../src/features/work/workMath.js';
import { toolLimits } from '../src/features/tools/toolsMath.js';

const NOW = new Date('2026-12-16T10:00:00');
const hammer = { id: 'h1', tool: 'hammer', size: '6.5', status: 'active', purchasedOn: '2026-11-01' };
const bit = { id: 'b1', tool: 'bit', size: '6.5', status: 'active', purchasedOn: '2026-11-01' };
const bill = (id, day, ft) => ({ id, billDate: day, snapshot: { docType: 'INVOICE', totalDepth: ft } });
const bills = [bill('a', '2026-11-05', 600), bill('b', '2026-11-20', 800), bill('c', '2026-12-05', 700), { ...bill('q', '2026-12-06', 900), snapshot: { docType: 'QUOTATION', totalDepth: 900 } }];

describe('hammer serviced (owner 5-B)', () => {
    it('saves date, parts, note, cost; refuses empty or bad input', () => {
        const r = addService(hammer, { date: '2026-11-20', parts: ['Piston', 'Piston', ' '], cost: '4,500' }, NOW);
        expect(r.tool.services).toHaveLength(1);
        expect(r.record).toMatchObject({ date: '2026-11-20', parts: ['Piston'], cost: 4500 });
        expect(addService(hammer, { date: '2026-11-20' }, NOW).error).toMatch(/Tick what was done/);
        expect(addService(hammer, { date: '2026-12-20', parts: ['Chuck'] }, NOW).error).toMatch(/after today/);
        expect(addService(hammer, { parts: ['Chuck'], cost: 'abc' }, NOW).error).toMatch(/rupees/);
        expect(addService(bit, { parts: ['Chuck'] }, NOW).error).toBeTruthy();
    });
    it('feet since the last service count only later bills', () => {
        expect(feetSinceService(hammer, bills)).toBe(2100);
        const t = addService(hammer, { date: '2026-11-20', parts: ['Chuck'] }, NOW).tool;
        expect(lastService(t).date).toBe('2026-11-20');
        expect(feetSinceService(t, bills)).toBe(700); // the 20 Nov bill was before the service
        expect(feetSinceService(removeCare(t, t.services[0].id, NOW), bills)).toBe(2100);
    });
    it('due list: empty setting = no reminder; due when feet since ≥ every', () => {
        expect(hammersDue([hammer], bills, null)).toEqual([]);
        expect(hammersDue([hammer], bills, '')).toEqual([]);
        expect(hammersDue([hammer], bills, 2000).map((x) => [x.tool.id, x.since])).toEqual([['h1', 2100]]);
        const done = addService(hammer, { date: '2026-11-20', parts: ['Chuck'] }, NOW).tool;
        expect(hammersDue([done], bills, 2000)).toEqual([]);
        expect(hammersDue([{ ...hammer, status: 'finished' }], bills, 2000)).toEqual([]);
    });
    it('the setting is empty by default (owner pick 8)', () => {
        expect(toolLimits({}).hammerServiceFt).toBe(null);
        expect(toolLimits({ hammerServiceFt: 2000 }).hammerServiceFt).toBe(2000);
    });
});

describe('bit sharpened', () => {
    it('saves the size after; Work details starts from it', () => {
        const r = addSharpen(bit, { date: '2026-12-08', mmAfter: 165.2, cost: 350 }, NOW);
        expect(r.record).toMatchObject({ mmAfter: 165, cost: 350 });
        expect(addSharpen(bit, { mmAfter: '' }, NOW).error).toMatch(/size after/);
        const usage = { b1: { mm: [{ day: '2026-12-05', mm: 160 }] } };
        expect(lastMm(bit, usage)).toBe(160);
        expect(lastMm(r.tool, usage)).toBe(165); // sharpened after its last bore
        const later = { b1: { mm: [{ day: '2026-12-05', mm: 160 }, { day: '2026-12-10', mm: 163.5 }] } };
        expect(lastMm(r.tool, later)).toBe(163.5); // a bore after sharpening measured again
    });
});
