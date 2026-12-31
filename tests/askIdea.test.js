// The idea of the day: only from the numbers, one a day, and nothing when there is nothing to say.
import { describe, expect, it } from 'vitest';
import { ideasOf, pickIdea, resultOf } from '../src/features/ask/askIdea.js';
import { plusDays } from '../src/features/ask/askTime.js';

const today = '2026-12-31'; const ago = (n) => plusDays(today, -n);
const facts = (x = {}) => ({ today, rigs: [{ id: 'a', name: 'Rig 1' }, { id: 'b', name: 'Rig 2' }], bills: [], quotes: [], diesel: [], spend: [], buys: [], depth: [], dues: [], ...x });
const bore = (rig, n, ft = 600, x = {}) => ({ day: ago(n), rig, ft, total: 60000, disc: 0, place: '', ...x });
const many = (rig, k = 6) => Array.from({ length: k }, (_, i) => bore(rig, 2 + i * 6));
const fuel = (rig, amt, n = 5) => ({ day: ago(n), rig, amt });

describe('ideas', () => {
    it('says nothing before 5 bills, and nothing when all is well', () => {
        expect(ideasOf(facts({ bills: many('a', 4), dues: [{ name: 'Ravi', due: 90000, days: 100, id: 'r' }] }))).toEqual([]);
        expect(ideasOf(facts({ bills: [...many('a'), ...many('b')], diesel: [fuel('a', 200000), fuel('b', 202000)] }))).toEqual([]);
    });
    it('one rig burns more diesel', () => {
        const [x] = ideasOf(facts({ bills: [...many('a'), ...many('b')], diesel: [fuel('a', 198000), fuel('b', 230400)] })); // 3,600 ft each: ₹55 and ₹64
        expect([x.id, x.line, x.s, x.rows.map((r) => r.e)]).toEqual(['dieselrig|b', 'Rig 2 burns more diesel: about ₹21,500 a month', 'If Rig 2 burns as little as Rig 1', ['₹55', '₹64']]);
    });
    it('a discount: only when it is worth a word', () => {
        const old = [40, 60, 80].map((n) => bore('a', n, 600, { disc: 1600 })); const now = (d) => ideasOf(facts({ bills: [...many('a'), ...old, bore('a', 3, 600, { disc: d })] })).map((x) => x.kind);
        expect([now(3500), now(9000)]).toEqual([[], ['discount']]);
    });
    it('three times as much means something was not written: silent', () => { expect(ideasOf(facts({ bills: [...many('a'), ...many('b')], diesel: [fuel('a', 50000), fuel('b', 230400)] }))).toEqual([]); });
    it('a shop, a due, quotations, an expense that grew', () => {
        const old = Array.from({ length: 12 }, (_, i) => ({ day: ago(35 + i * 7), key: 'puncture', label: 'Puncture', amt: 1000 }));
        const l = ideasOf(facts({
            bills: many('a'), dues: [{ name: 'Ravi', due: 90000, days: 100, id: 'r' }], quotes: [5, 8, 12].map((n) => ({ day: ago(n), total: 70000 })),
            buys: [{ day: ago(20), shop: 'Sri Pipes', size: '7 inch', ft: 1200, amt: 1200 * 340 }, { day: ago(50), shop: 'KVR', size: '7 inch', ft: 1200, amt: 1200 * 302 }],
            spend: [...old, { day: ago(3), key: 'puncture', label: 'Puncture', amt: 6000 }, { day: ago(9), key: 'puncture', label: 'Puncture', amt: 4000 }]
        }));
        expect(l.map((x) => [x.kind, x.line])).toEqual([['due', 'Ravi: ₹90,000 waits for 100 days'], ['shop', '7 inch pipe costs ₹38 a foot more at Sri Pipes'], ['quotes', '3 quotations wait for an answer'], ['spend', 'Puncture: ₹6,000 more than usual this month']]);
        for (const x of l) { expect(x.look.length).toBe(3); expect(x.line.length).toBeLessThan(64); }
    });
});

describe('one a day', () => {
    const l = [{ id: 'due|r', kind: 'due', w: 10800 }, { id: 'quotes|q', kind: 'quotes', w: 6300 }];
    it('not the same again for 14 days, and less often when it was not useful', () => {
        expect(pickIdea(l, {}, today).id).toBe('due|r');
        expect(pickIdea(l, { seen: { 'due|r': ago(3) } }, today).id).toBe('quotes|q'); expect(pickIdea(l, { seen: { 'due|r': ago(14) } }, today).id).toBe('due|r');
        expect(pickIdea(l, { no: { due: 1 } }, today).id).toBe('quotes|q'); expect(pickIdea(l, { no: { due: 6, quotes: 6 } }, today)).toBe(null);
        expect(pickIdea(l, { doing: [{ id: 'due|r' }] }, today).id).toBe('quotes|q');
    });
    it('after 7 days it tells how it went', () => {
        const mem = { doing: [{ id: 'dieselrig|b', kind: 'dieselrig', day: ago(8), m: 64, unit: 'a foot', what: 'Diesel of Rig 2', look: ['x'] }] };
        const f = facts({ bills: [bore('b', 2), bore('b', 5)], diesel: [fuel('b', 69600, 4)] });
        expect(resultOf(mem, f)).toMatchObject({ kind: 'result', of: 'dieselrig|b', good: true, line: 'Diesel of Rig 2: ₹64 a foot → ₹58' });
        expect(resultOf({ doing: [{ ...mem.doing[0], day: ago(4) }] }, f)).toBe(null); // too early
        expect(resultOf(mem, facts())).toBe(null); // no new bore yet
        expect(resultOf({ doing: [{ ...mem.doing[0], day: ago(25) }] }, facts())).toEqual({ drop: 'dieselrig|b' });
        expect(resultOf({ doing: [{ id: 'due|r', kind: 'due', day: ago(8), m: 90000, unit: '', what: 'Due of Ravi' }] }, facts()).line).toBe('Due of Ravi: paid. Well done!');
    });
});
