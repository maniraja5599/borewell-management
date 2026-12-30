// What stands beside Chittu while it looks, and what it says it does (src/features/ask/askActs.js).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACTS, actOf, barsOf, dayOf, plateOf, subjectOf, wordsOf } from '../src/features/ask/askActs.js';

const read = (f) => readFileSync(new URL(`../src/features/${f}`, import.meta.url), 'utf8');
const keys = (src, name) => { const i = src.indexOf(`export const ${name}`); return [...src.slice(i, src.indexOf('\n};', i)).matchAll(/(\w+): \['/g)].map((m) => m[1]); };
const props = read('ask/askProps.js');

describe('an act for every question', () => {
    it('every question of the owner, of the app and of the staff page has one', () => {
        const all = [...keys(read('ask/askAnswers.js'), 'ASKABLE'), ...keys(read('ask/askAppList.js'), 'APP_ASKABLE')]; expect(all.length).toBeGreaterThan(70);
        expect(all.filter((id) => !ACTS[id])).toEqual([]);
        const mine = keys(read('mywork/myAsk.js'), 'MINE'); expect(mine.length).toBe(9); expect([...mine, 'holiday', 'day'].filter((id) => !ACTS[`my${id}`])).toEqual([]);
    });
    it('each act can be drawn; three steps; words that fit on the sign', () => {
        for (const [id, [kind, label, ...steps]] of Object.entries(ACTS)) { expect([id, new RegExp(`^    ${kind}\\(p`, 'm').test(props)]).toEqual([id, true]); expect([id, label.length <= 18, steps.length >= 2 && steps.length <= 3]).toEqual([id, true, true]); }
        for (const id of [...Object.keys(ACTS), '']) expect(actOf(id, { head: 'x' }, { today: '2026-12-30' }).steps.length).toBe(3);
    });
    it('a greeting, a failure and "not opened for you" need no looking', () => { for (const [id, a] of [['hello', {}], ['thanks', {}], ['due', { failed: true }], ['due', { shut: true }]]) expect(actOf(id, a).kind).toBe(''); expect(subjectOf('hello')).toBe(''); });
});
it('the list of the app subjects imports nothing: else the built app starts without it', () => { expect(read('ask/askAppList.js')).not.toMatch(/^import/m); });
describe('the numbers beside Chittu are the ones of the answer', () => {
    it('only from the headline, in the unit of the act', () => {
        expect(plateOf('tank', { head: 'Rig 1 has about 420.5 L left' })).toEqual({ n: 420.5, pre: '', post: ' L', dec: 1 });
        expect(plateOf('tank', { head: 'I do not know the tank level yet.', s: '550 L filled this month' })).toBe(null);
        expect(plateOf('coins', { head: '7 people have to pay ₹6,03,600' }).n).toBe(603600);
        expect(plateOf('rig', { head: 'இந்த மாசம் 8 போர், 3,620 அடி' }).n).toBe(3620);
        expect([plateOf('people', { head: '5 came' }), plateOf('rig', { head: 'No bore today.' })]).toEqual([null, null]);
    });
    it('bars: the two sides of the answer, else lines of one kind, else none (then money)', () => {
        expect(barsOf({ bars: [['Nov', 5], ['Dec', 9]] })).toEqual([['Nov', 5], ['Dec', 9]]);
        expect(barsOf({ rows: [{ t: 'A', e: '₹1,200' }, { t: 'B', e: '18 L' }, { t: 'C', e: '₹900' }] })).toEqual([['A', 1200], ['C', 900]]);
        expect([barsOf({ rows: [{ t: 'A', e: '₹1,200' }] }), barsOf({}), barsOf({ rows: [{ t: 'A', e: '−₹5' }, { t: 'B', e: '₹7' }] })]).toEqual([[], [], []]);
        expect(actOf('profit', { head: 'Profit ₹500' }).kind).toBe('coins');
    });
    it('the calendar stops on the day that is said, over the new year too', () => {
        expect(dayOf({ head: 'Next: Selvi', rows: [{ s: 'Sat 2 Jan, Rig 2' }] }, '2026-12-30')).toBe('2027-01-02');
        expect(dayOf({ head: 'on 28 Dec' }, '2027-01-03')).toBe('2026-12-28'); expect(dayOf({ head: '20 Dec 2025' }, '2026-12-30')).toBe('2025-12-20');
        expect([dayOf({ head: '31 Feb' }, '2026-12-30'), dayOf({}, '2026-12-30')]).toEqual(['2026-12-30', '2026-12-30']);
    });
    it('no tick on somebody who did not come; water only when it is written', () => {
        expect(actOf('staff', { head: '1 of 2 came', rows: [{ t: 'Ravi', tick: true }, { t: 'Kumar', tick: false }] }, { today: '2026-12-30' }).ticks).toEqual([true, false]);
        expect([actOf('water', { head: 'x' }).water, actOf('water', { head: 'x', rows: [{ t: 'a' }] }).water]).toEqual([false, true]);
    });
});
describe('the headline is written', () => {
    const back = (t) => wordsOf(t).map((w) => w.t).join(' ');
    it('says exactly the same words', () => { for (const t of ['7 people have to pay ₹6,03,600', 'இந்த மாசம் 8 போர், 3,620 அடி', '']) expect(back(t)).toBe(t); });
    it('one amount runs up, never a date or a bill number', () => {
        const run = (t) => wordsOf(t).filter((w) => w.n).map((w) => [w.pre, w.n, w.dec, w.post]);
        expect(run('Rig 2 did 3,620 ft and ₹7,44,100.')).toEqual([['', 3620, 0, '']]); expect(run('Got ₹1,250.50, more than before')).toEqual([['₹', 1250.5, 2, ',']]);
        expect([run('Bill 118 of 21 Dec 2026'), run('8 bores this month')]).toEqual([[], []]);
    });
});
