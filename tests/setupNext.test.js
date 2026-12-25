// Rig set-up in words (25 Dec 2026): what is left for each vehicle, and "What happens now" after the set-up.
import { describe, it, expect, afterEach } from 'vitest';
import { leftGroups, leftLine, whatNext } from '../src/features/units/setupNext.js';
import { makeUnit, missingItems, setPapers, setService, makeVehicle } from '../src/features/units/unitMath.js';
import { drawIcons } from '../src/ui/icon.js';

const NOW = new Date('2026-12-25T06:00:00Z');
const T = '2026-12-25';
const R = 'rig-1';
const v = (input) => makeVehicle({ rigId: R, ...input }, { now: NOW }).vehicle;
const unit = (answers = {}) => makeUnit(R, { answers: { support: 'yes', extras: 'done', readings: 'month', ...answers } }, null, NOW);

describe('leftGroups', () => {
    it('one row for each vehicle; its steps are only its own', () => {
        const list = [unit(), v({ type: 'rig', number: 'TN45AB1234', km: 62000 }), v({ type: 'bike' })];
        const g = leftGroups(list, R);
        expect(g.map((x) => x.title)).toEqual(['Rig vehicle', 'Bike']);
        expect(g[0].what.join()).toContain('hour meter');
        expect(g[1].what[0]).toBe('number');
        expect(new Set(g.flatMap((x) => x.steps)).size).toBe(g.flatMap((x) => x.steps).length);
        expect(g.reduce((s, x) => s + x.n, 0)).toBe(missingItems(list, R).length);
    });
    it('the short line says how many more', () => {
        const g = [{ title: 'A', what: ['x', 'y'] }, { title: 'B', what: ['z'] }, { title: 'C', what: ['q'] }];
        expect(leftLine(g)).toBe('A: x, y. B: z. +1 more');
        expect(leftLine(g.slice(0, 1))).toBe('A: x, y');
        expect(leftLine([])).toBe('');
    });
});

describe('whatNext', () => {
    const papers = (dates) => setPapers(v({ type: 'rig', number: 'X', km: 62000, hrs: 100 }), Object.entries(dates).map(([key, till]) => ({ key, till })), { now: NOW }).vehicle;
    it('papers: late, from today, from a day 15 days before', () => {
        const rows = whatNext([unit({ readings: 'no' }), papers({ insurance: '2026-12-20', road_tax: '2027-01-05', fc: '2027-03-15' })], null, R, T).filter((r) => r.kind === 'paper');
        expect(rows.map((r) => r.chip)).toEqual(['Late', 'From today', 'From 28 Feb']);
        expect(rows[0].sub).toMatch(/^Ended /);
        expect(rows[2].sub).toMatch(/^Ends /);
    });
    it('more than four papers: the rest in one row, one or many', () => {
        const list = (n) => [unit({ readings: 'no' }), papers(Object.fromEntries(['insurance', 'road_tax', 'fc', 'puc', 'permit'].slice(0, n).map((k, i) => [k, `2027-0${i + 2}-10`])))];
        expect(whatNext(list(5), null, R, T).at(-1).title).toBe('1 more paper');
        expect(whatNext(list(5), null, R, T, { papers: 2 }).at(-1).title).toBe('3 more papers');
        expect(whatNext(list(4), null, R, T).some((r) => /more/.test(r.title))).toBe(false);
    });
    it('service: how often, how much before, how much left', () => {
        const rig = setService(v({ type: 'rig', km: 62000, hrs: 100 }), { on: true, items: [{ key: 'lorry', label: 'Lorry service', meter: 'km', every: 10000, lastAt: 60000 }, { key: 'deck', label: 'Deck engine service', meter: 'hrs', every: 250 }] }, { now: NOW }).vehicle;
        const rows = whatNext([unit({ readings: 'no' }), rig], null, R, T).filter((r) => r.kind === 'service');
        const lorry = rows.find((r) => /Lorry/.test(r.title)); const deck = rows.find((r) => /Deck/.test(r.title));
        expect(lorry.sub).toBe('Every 10,000 km. We tell you 1,000 km before');
        expect(lorry.chip).toMatch(/8,000 km/);
        expect(deck.chip).toBe('Not yet');
    });
    it('EMI and readings; a closed loan and "Don\'t ask" show nothing', () => {
        const list = [unit(), v({ type: 'rig', km: 1, hrs: 1 })];
        const loan = { on: true, amount: 85000, day: 5, before: 3, startMonth: '2027-01', paid: [] };
        const rows = whatNext(list, { loan }, R, T);
        expect(rows.find((r) => r.kind === 'emi')).toMatchObject({ title: 'Loan EMI ₹85,000', chip: 'From 2 Jan' });
        expect(rows.find((r) => r.kind === 'readings').chip).toBe('Every month');
        expect(whatNext([unit({ readings: 'no' }), list[1]], { loan: { ...loan, closedOn: T } }, R, T)).toEqual([]);
    });
    it('nothing set up, old or broken records: no crash', () => {
        expect(whatNext([], null, R, T)).toEqual([]);
        expect(whatNext([null, { id: 'x' }, { id: 'y', rigId: R, type: 'gone' }], {}, R, T)).toEqual([]);
        expect(leftGroups([], R)).toBeInstanceOf(Array);
    });
});

describe('drawIcons', () => {
    const doc = globalThis.document; const win = globalThis.window;
    afterEach(() => { globalThis.document = doc; globalThis.window = win; });
    const node = (tag, name, cls = '') => ({ tagName: tag, getAttribute: () => name, classList: { contains: (c) => cls.split(' ').includes(c) } });
    it('gives lucide only the icons that are not drawn yet, or changed', () => {
        const seen = [];
        const all = [node('svg', 'x', 'lucide lucide-x'), node('i', 'plus'), node('svg', 'eye-off', 'lucide lucide-eye')];
        globalThis.document = { querySelectorAll: () => all };
        globalThis.window = { lucide: { createIcons: ({ root }) => seen.push(...root.querySelectorAll('[data-lucide]').map((n) => n.getAttribute())) } };
        drawIcons();
        expect(seen).toEqual(['plus', 'eye-off']);
    });
    it('the icon file is missing or fails: the page goes on', () => {
        globalThis.document = { querySelectorAll: () => [node('i', 'x')] };
        globalThis.window = {}; expect(() => drawIcons()).not.toThrow();
        globalThis.window = { lucide: { createIcons: () => { throw new Error('x'); } } }; expect(() => drawIcons()).not.toThrow();
    });
});
