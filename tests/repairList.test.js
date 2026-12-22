import { describe, it, expect } from 'vitest';
import { repairList } from '../src/data/sanitize.js';

describe('one damaged row must not stop the app', () => {
    it('good rows are the same objects and the same list', () => {
        const list = [{ id: 'a', snapshot: { x: 1 }, payments: [{ amount: 5 }] }, { id: 'b' }];
        expect(repairList('history', list)).toBe(list);
    });
    it('rows that are not records are dropped, the others stay as they are', () => {
        const good = { id: 'a', snapshot: {} };
        const out = repairList('history', [null, 'x', 7, [], good]);
        expect(out).toEqual([good]);
        expect(out[0]).toBe(good);
    });
    it('a bill whose details or payments cannot be read still shows, with its other values', () => {
        const out = repairList('history', [{ id: 'a', total: 500, snapshot: null, payments: 'x' }, { id: 'b', payments: [null, { amount: 9 }] }]);
        expect(out).toEqual([{ id: 'a', total: 500, snapshot: {}, payments: [] }, { id: 'b', payments: [{ amount: 9 }] }]);
    });
    it('a date or name saved as a number is read as text; an object there becomes empty', () => {
        expect(repairList('stock', [{ id: 'a', date: 20261222, dealer: 55, from: { a: 1 }, note: null }])).toEqual([{ id: 'a', date: '20261222', dealer: '55', from: '', note: null }]);
    });
    it('every real field shape is left alone: papers and services are lists, opening and work are details', () => {
        const rows = {
            vehicles: { id: 'v', type: 'rig', number: 'TN45AB1234', papers: [{ key: 'insurance', till: '2026-12-20' }], service: { on: true, items: [{ key: 'oil' }] } },
            tools: { id: 't', code: 'KB-1', dealerLog: [{ problem: 'x' }], sharpens: [{ mmAfter: 160 }], services: [{ date: '2026-12-01' }] },
            workers: { id: 'w', name: 'K', wages: [{ from: '2026-01-01', perDay: 800 }], opening: { amount: 5, date: '2026-01-01' } },
            dealers: { id: 'd', name: 'S', names: ['Old'], opening: { amount: 5, date: '' } },
            history: { id: 'b', billNo: '1', snapshot: { a: 1 }, payments: [{ amount: 1 }], work: { bits: [], compEnd: 5 } },
            agents: { id: 'g', name: 'A', payments: [{ amount: 1 }] }
        };
        for (const [name, r] of Object.entries(rows)) { const list = [r]; expect(repairList(name, list)).toBe(list); expect(list[0]).toBe(r); }
    });
    it('not a list at all', () => { for (const v of [null, undefined, {}, 'x']) expect(repairList('customers', v)).toEqual([]); });
});
