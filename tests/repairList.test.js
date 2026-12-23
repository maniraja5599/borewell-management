import { describe, it, expect } from 'vitest';
import { repairList, repairSetting, usableCards } from '../src/data/sanitize.js';
import { readAccess } from '../src/cloud/access.js';
import { step } from '../src/app/safeStep.js';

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
    it('made / changed at a time kept as a number is read as a date again', () => {
        expect(repairList('history', [{ id: 'a', createdAt: 1766467200000, updatedAt: -5 }])).toEqual([{ id: 'a', createdAt: new Date(1766467200000).toISOString(), updatedAt: '' }]);
        const good = [{ id: 'a', createdAt: '2026-12-23T01:00:00Z', updatedAt: null }]; expect(repairList('history', good)).toBe(good);
    });
    it('not a list at all', () => { for (const v of [null, undefined, {}, 'x']) expect(repairList('customers', v)).toEqual([]); });
});

describe('damaged settings must not stop the app either (23 Dec 2026)', () => {
    const def = { name: 'Your company', phones: '', seq: 101, slabs: [{ rate: 90 }], on: true };
    it('a value of the wrong kind is put right, or is the default; good values and unknown keys stay', () => {
        expect(repairSetting(def, { name: 7, phones: 9842712345, seq: '205', slabs: 'x', on: false, extra: null })).toEqual({ name: '7', phones: '9842712345', seq: 205, slabs: [{ rate: 90 }], on: false, extra: null });
        expect(repairSetting(def, { name: null, seq: null, slabs: null })).toEqual(def);
        for (const v of [null, [], 'x', 5]) expect(repairSetting(def, v)).toEqual(def);
        const good = { name: 'SM', phones: '98', seq: 0, slabs: [], on: true }; expect(repairSetting(def, good)).toEqual(good);
        repairSetting(def, {}).slabs.push(1); expect(def.slabs).toHaveLength(1); // the default itself is never changed
    });
    it('rate cards without rates are left out', () => {
        const good = { id: 'a', rates: { baseDrillingRate: 90 } };
        expect(usableCards([null, 'x', { id: 'b' }, { id: 'c', rates: [] }, good])).toEqual([good]);
        for (const v of [null, {}, 'x']) expect(usableCards(v)).toEqual([]);
    });
    it('the role kept on the phone: lists are lists, an unknown role is never the owner, rubbish is "not signed in"', () => {
        expect(readAccess(JSON.stringify({ userId: 'u', companyId: 'c', role: 'boss', rigs: 'x', companies: null, invites: [null, { id: 1 }], perms: [] })))
            .toMatchObject({ role: 'manager', rigs: [], companies: [], invites: [{ id: 1 }], perms: {} });
        expect(readAccess(JSON.stringify({ userId: 'u', role: 'owner', rigs: [null, { id: 'r1' }, {}] }))).toMatchObject({ role: 'owner', rigs: [{ id: 'r1' }] });
        for (const v of [null, '', 'abc{', '[]', '{}', '5', '"x"']) expect(readAccess(v)).toBe(null);
    });
    it('a part that fails to start gives nothing back and the next one still starts', () => {
        const err = console.error; console.error = () => {};
        try { expect(step('bad', () => { throw new Error('x'); })).toBe(undefined); } finally { console.error = err; }
        expect(step('good', () => 5)).toBe(5);
    });
});
