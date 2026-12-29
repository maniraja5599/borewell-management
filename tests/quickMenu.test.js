import { describe, it, expect } from 'vitest';
import { readState, noteUse, split, toggle, move, setAuto, timesNow, noticeNow, noticesNow, MAX } from '../src/features/quick/quickMath.js';
import { stateOf, problem, addDays } from '../src/admin/noticesPage.js';

const NOW = Date.parse('2026-12-23T06:00:00Z');
const ALL = ['Money', 'Customers', 'Rates & slabs', 'Agents', 'Staff', 'Expenses', 'Work log', 'Stock', 'Bits', 'Hammers', 'Rigs & vehicles', 'Help guide'];
const use = (s, n, k, now = NOW) => { for (let i = 0; i < k; i++) s = noteUse(s, n, now); return s; };

describe('quick menu bar', () => {
    it('a new person: Stock, Bits, Hammers, Staff, Rates; never a page of the bottom bar', () => {
        const r = split(readState(null), ALL, NOW);
        expect(r.bar).toEqual(['Stock', 'Bits', 'Hammers', 'Staff', 'Rates & slabs']);
        expect(r.more).toContain('Money'); expect([...r.bar, ...r.more]).not.toContain('Expenses');
    });
    it('only pages this person may open; with few pages the bar still has something', () => {
        expect(split(readState(null), ['Customers', 'Help guide'], NOW).bar).toEqual(['Customers', 'Help guide']);
        expect(split(readState(null), [], NOW)).toEqual({ bar: [], more: [] });
    });
    it('most used first, and a page opened often comes in by itself', () => {
        const s = use(use(readState(null), 'Rates & slabs', 5), 'Work log', 9);
        expect(split(s, ALL, NOW).bar).toEqual(['Work log', 'Rates & slabs', 'Stock', 'Bits', 'Hammers', 'Staff']);
        expect(timesNow(s, 'Work log', NOW)).toBe(9);
    });
    it('the last month counts half, older months are forgotten', () => {
        let s = use(readState(null), 'Staff', 10, Date.parse('2026-10-10T06:00:00Z'));
        s = use(s, 'Bits', 6, Date.parse('2026-11-10T06:00:00Z')); s = use(s, 'Stock', 4);
        expect(Object.keys(s.uses).sort()).toEqual(['2026-11', '2026-12']);
        expect(split(s, ALL, NOW).bar.slice(0, 2)).toEqual(['Stock', 'Bits']);
        const jan = use(s, 'Staff', 1, Date.parse('2027-01-02T06:00:00Z')); expect(Object.keys(jan.uses).sort()).toEqual(['2026-12', '2027-01']);
    });
    it('turned off stays off, even when used a lot; turned on stays on', () => {
        let s = toggle(use(readState(null), 'Staff', 20), 'Staff', false);
        expect(split(s, ALL, NOW).bar).not.toContain('Staff');
        s = toggle(s, 'Agents', true); expect(split(s, ALL, NOW).bar).toContain('Agents');
        s = toggle(s, 'Staff', true); expect(split(s, ALL, NOW).bar[0]).toBe('Staff');
        let none = readState(null); for (const n of ['Stock', 'Bits', 'Hammers', 'Staff', 'Rates & slabs']) none = toggle(none, n, false);
        expect(split(none, ALL, NOW).bar).toEqual([]);
    });
    it('own order: arrows switch "Most used first" off and nothing else moves', () => {
        let s = use(readState(null), 'Rates & slabs', 9); const bar = split(s, ALL, NOW).bar;
        s = move(s, bar, 'Stock', -1); expect(s.auto).toBe(false);
        expect(split(s, ALL, NOW).bar).toEqual(['Stock', 'Rates & slabs', 'Bits', 'Hammers', 'Staff']);
        s = use(s, 'Work log', 30); expect(split(s, ALL, NOW).bar).toEqual(['Stock', 'Rates & slabs', 'Bits', 'Hammers', 'Staff']);
        expect(move(s, ['Stock'], 'Stock', -1)).toBe(s); expect(move(s, ['Stock'], 'Gone', 1)).toBe(s);
        expect(split(setAuto(s, bar, true), ALL, NOW).bar[0]).toBe('Work log');
        expect(split(setAuto(readState(null), bar, false), ALL, NOW).bar).toEqual(bar);
    });
    it('"Tools" chosen, used or switched off before now counts for Bits and for Hammers (25 Dec 2026)', () => {
        const s = readState({ on: ['Tools'], off: [], order: ['Tools', 'Stock'], auto: false, uses: { '2026-12': { Tools: 7 } } });
        expect([timesNow(s, 'Bits', NOW), timesNow(s, 'Hammers', NOW)]).toEqual([7, 7]);
        expect(split(s, ALL, NOW).bar.slice(0, 3)).toEqual(['Bits', 'Hammers', 'Stock']);
        const off = split(readState({ off: ['Tools'] }), ALL, NOW).bar; expect(off).not.toContain('Bits'); expect(off).not.toContain('Hammers');
    });
    it('damaged or somebody else\'s memory starts fresh', () => {
        for (const raw of ['{', '[]', 'null', '5', { on: 'x', off: 7, order: [null, 3], uses: { bad: 1, '2026-12': { Stock: 'x', Staff: -2 } } }]) expect(split(readState(raw), ALL, NOW).bar).toEqual(['Stock', 'Bits', 'Hammers', 'Staff', 'Rates & slabs']);
        expect(readState({ user: 'a', off: ['Stock'] }, 'b').off).toEqual([]);
        expect(readState({ user: 'a', off: ['Stock'] }, 'a').off).toEqual(['Stock']);
    });
    it('never more than the bar can hold', () => { let s = readState(null); for (const n of ALL) s = toggle(s, n, true); expect(split(s, ALL, NOW).bar).toHaveLength(MAX); });
});

describe('message line', () => {
    const n = { id: 4, title: 'Happy Pongal!', from: '2027-01-14', till: '2027-01-16' };
    it('only on its days, until closed', () => {
        expect(noticeNow(n, [], '2027-01-13')).toBe(null); expect(noticeNow(n, [], '2027-01-14')).toBe(n);
        expect(noticeNow(n, [], '2027-01-16')).toBe(n); expect(noticeNow(n, [], '2027-01-17')).toBe(null);
        expect(noticeNow(n, ['4'], '2027-01-15')).toBe(null); expect(noticeNow(n, 'x', '2027-01-15')).toBe(n);
        for (const bad of [null, 'x', {}, { id: 1 }, { id: 1, title: ' ' }, { id: 1, title: 5 }]) expect(noticeNow(bad, [], '2027-01-15')).toBe(null);
    });
    it('more than one: in the order of the server, without closed, old, double and broken ones, five at most', () => {
        const m = (id, x) => ({ id, title: `M${id}`, from: '2027-01-14', till: '2027-01-16', ...x }); const ids = (box) => noticesNow(box, '2027-01-15').map((n) => n.id);
        expect(ids({ notices: [m(9), m(4), m('4'), m(3, { till: '2027-01-14' }), null, m(2)], closed: ['2'] })).toEqual([9, 4]);
        expect(ids({ notices: [1, 2, 3, 4, 5, 6, 7].map((n) => m(n)) })).toEqual([1, 2, 3, 4, 5]);
        expect(ids({ notice: m(8) })).toEqual([8]); // kept by an app before 2.145
        expect(ids({ notices: [], notice: m(8) })).toEqual([]);
        for (const bad of [null, {}, { notices: 'x' }, { notices: null, closed: 5 }]) expect(noticesNow(bad, '2027-01-15')).toEqual([]);
    });
    it('admin form and list', () => {
        const f = { title: 'Hi all', body: '', from: '2027-01-14', till: '2027-01-16' };
        expect(problem(f, '2027-01-14')).toBe(''); expect(problem({ ...f, title: ' ' }, '2027-01-14')).toMatch(/title/); expect(problem(f, '2027-01-15')).toMatch(/already/);
        expect(problem({ ...f, till: '2027-01-13' }, '2027-01-10')).toMatch(/before/); expect(problem({ ...f, till: '2027-04-13' }, '2027-01-10')).toMatch(/60/);
        expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
        expect(['2027-01-13', '2027-01-15', '2027-01-20'].map((d) => stateOf(n, d)[0])).toEqual(['Waiting', 'Showing', 'Over']); expect(stateOf({ ...n, stopped: true }, '2027-01-15')[0]).toBe('Stopped');
    });
});
