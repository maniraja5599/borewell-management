// My plan: the price and all rates (src/features/team/planPage.js), owner's picks A of 26 Dec 2026.
import { describe, it, expect } from 'vitest';
import { planTileSub, rateRows } from '../src/features/team/planPage.js';

const prices = { month: [359, 179, 119, 99], year: [2999, 1499, 999, 799] };

describe('My plan: what it costs', () => {
    it('an early user: half of every rate, the full one next to it', () => {
        expect(rateRows(prices, true).map((r) => [r.name, r.year, r.wasYear, r.month])).toEqual([['1st rig', 1499, 2999, 179], ['2nd rig', 749, 1499, 89], ['3rd rig', 499, 999, 59], ['4th rig and more, each', 399, 799, 49]]);
    });
    it('a later user pays the full rate; one price for all is one line; no price, no list', () => {
        expect(rateRows(prices, false).map((r) => [r.year, r.wasYear, r.month])).toEqual([[2999, 0, 359], [1499, 0, 179], [999, 0, 119], [799, 0, 99]]);
        expect(rateRows({ month: [299], year: [2499] }, false)).toEqual([{ name: 'Each rig', year: 2499, wasYear: 0, month: 299 }]);
        expect(rateRows(null, true)).toEqual([]);
    });
    it('the Menu tile: one date is one line, a rig that ends earlier is named', () => {
        const now = Date.parse('2028-03-28T06:00:00Z'); const on = (id, paid_until) => ({ id, name: `Rig ${id}`, active: Date.parse(paid_until) > now, trial_ends_at: '2027-03-31T18:29:59Z', paid_until });
        const END = '2028-03-31T18:29:59Z';
        expect(planTileSub([on('1', END), on('2', END)], now)).toBe('4 days left');
        expect(planTileSub([on('1', '2029-03-31T18:29:59Z'), on('2', END)], now)).toBe('Rig 2: 4 days left');
        expect(planTileSub([on('1', '2028-03-01T00:00:00Z')], now)).toBe('Plan ended · renew');
    });
});
