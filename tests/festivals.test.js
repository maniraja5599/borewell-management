// The admin's Festivals page: what a row says, what waits for a yes, what is wrong with the form.
import { describe, it, expect } from 'vitest';
import { dayLine, festProblem, festivalsToDo, shortDay } from '../src/admin/festivalsPage.js';
import { FEST_PICS } from '../src/ui/festPics.js';
import { has3d, svg3d } from '../src/ui/icons3d.js';
import { alertMessage } from '../supabase/functions/drillrig-push/messages.js';

const T = '2027-03-01'; const r = (x) => ({ key: 'pongal', on: true, ask: false, ok: false, day: '2027-01-15', ...x });
describe('festivals', () => {
    it('the line under the name', () => {
        expect(dayLine(r(), T, 2027)).toEqual(['15 Jan', false]);
        expect(dayLine(r({ day: '2028-01-15' }), T, 2027)).toEqual(['15 Jan 2028', false]);
        expect(dayLine(r({ key: 'ramzan', ask: true, day: '2027-03-10' }), T, 2027)).toEqual(['about 10 Mar, asks you 7 days before', true]);
        expect(dayLine(r({ key: 'deepavali', ask: true, day: '2027-10-28' }), T, 2027)).toEqual(['28 Oct, asks you 7 days before', true]);
        expect(dayLine(r({ ask: true, day: '2027-03-08' }), T, 2027)).toEqual(['8 Mar: is it right?', true]);
        expect(dayLine(r({ ask: true, ok: true, day: '2027-03-08' }), T, 2027)).toEqual(['8 Mar, you said yes', false]);
        expect(dayLine(r({ day: null }), T, 2027)).toEqual(['Date to set', true]);
        expect(shortDay('2027-12-05')).toBe('5 Dec');
    });
    it('what waits: near and not said yes, or no day in a new year; not the ones that are off', () => {
        const near = { ask: true, day: '2027-03-08' };
        expect(festivalsToDo({ today: T, rows: [r(), r(near), r({ ...near, ok: true }), r({ ...near, on: false }), r({ ...near, day: '2027-03-09' }), r({ day: null, to_set: true }), r({ day: null })] })).toBe(2);
        expect(festivalsToDo(null)).toBe(0);
    });
    it('the form', () => {
        const ok = { name: 'Onam', title: 'Happy Onam!', body: '', day: '2027-09-01' };
        expect(festProblem(ok, { today: T, add: true })).toBe('');
        for (const [x, w] of [[{ name: '' }, /name/], [{ title: ' ' }, /title/], [{ body: 'x'.repeat(141) }, /140/], [{ day: '' }, /Pick/], [{ day: '2027-02-01' }, /over/], [{ day: '2029-02-01' }, /12 months/]]) expect(festProblem({ ...ok, ...x }, { today: T, add: true })).toMatch(w);
        expect(festProblem({ title: 'Eid Mubarak!', body: '', day: '' }, { today: T, had: '' })).toBe(''); // words can change before the day is known
    });
    it('every picture draws; the phone message has it, an unknown one is the bell', () => {
        for (const [k] of FEST_PICS) { expect(has3d(k), k).toBe(true); expect(svg3d(k, 34)).toContain('<svg'); expect(alertMessage('notice', { id: 1, title: 'Hello', pic: k }).pic).toBe(k); }
        expect(alertMessage('notice', { id: 1, title: 'Hello', pic: 'zzz' }).pic).toBe('bell'); expect(alertMessage('notice', { id: 1, title: 'Hello' }).pic).toBe('bell');
    });
});
