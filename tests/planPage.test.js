// My plan: the price and all rates (src/features/team/planPage.js), owner's picks A of 26 Dec 2026.
import { describe, it, expect } from 'vitest';
import { priceAfter, rateRows } from '../src/features/team/planPage.js';

const prices = { month: [359, 179, 119, 99], year: [2999, 1499, 999, 799] };
const rig = (id, paid_until = null) => ({ id, name: `Rig ${id}`, paid_until });

describe('My plan: what it costs', () => {
    it('an early user: half of every rate, the full one next to it', () => {
        expect(rateRows(prices, true).map((r) => [r.name, r.year, r.wasYear, r.month])).toEqual([['1st rig', 1499, 2999, 179], ['2nd rig', 749, 1499, 89], ['3rd rig', 499, 999, 59], ['4th rig and more, each', 399, 799, 49]]);
    });
    it('a later user pays the full rate; one price for all is one line; no price, no list', () => {
        expect(rateRows(prices, false).map((r) => [r.year, r.wasYear, r.month])).toEqual([[2999, 0, 359], [1499, 0, 179], [999, 0, 119], [799, 0, 99]]);
        expect(rateRows({ month: [299], year: [2499] }, false)).toEqual([{ name: 'Each rig', year: 2499, wasYear: 0, month: 299 }]);
        expect(rateRows(null, true)).toEqual([]);
    });
    it('the price stays also when a coupon or a payment gave more days (it was missing on the phone of the owner)', () => {
        expect(priceAfter([rig('1', '2027-06-30T12:00:00Z')], prices, true)).toEqual({ year: 1499, was: 2999, month: 179, half: true, n: 1 });
        expect(priceAfter([rig('1'), rig('2')], prices, true)).toMatchObject({ year: 2249, was: 4498, n: 2 });
        expect(priceAfter([rig('1')], null, true)).toBe(null);
    });
});
