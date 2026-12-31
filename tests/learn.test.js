import { describe, it, expect } from 'vitest';
import { learnAll, costOf, known } from '../src/features/money/learn.js';
import { business } from './helpers-business.mjs';

const middle = (a) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) / 2)];
/** How far off the cost of the next bores is, over some businesses: [middle error, part inside the range]. */
function trial(habit, at, seeds = 20) {
    const err = []; let inside = 0; let all = 0;
    for (let s = 1; s <= seeds; s++) {
        const z = business(s * 97 + 5, habit);
        const today = z.bores[Math.min(at, z.bores.length - 9)].t;
        const L = learnAll({ bores: z.bores.filter((b) => b.t <= today), spend: z.spend, today });
        for (const b of z.bores.filter((x) => x.t > today).slice(0, 8)) {
            const c = costOf({ t: b.t, rig: b.rig, ft: b.ft, hrs: b.hrs }, L);
            const cost = c.rows.reduce((t, r) => t + r.y, 0); const sd = Math.sqrt(c.rows.reduce((t, r) => t + r.sd ** 2, 0)); const real = Object.values(b.T).reduce((x, y) => x + y, 0);
            err.push(Math.abs(cost - real) / real); all++; if (Math.abs(cost - real) <= 1.28 * sd) inside++;
        }
    }
    return [middle(err), inside / all];
}

describe('learning what a bore costs', { timeout: 60000 }, () => {
    it('is near after a few months, and the range shown is honest', () => {
        const [off, inside] = trial({}, 80);
        expect(off).toBeLessThan(0.08);
        expect(inside).toBeGreaterThan(0.72);
    });
    it('gets better with more bores', () => {
        expect(trial({}, 80)[0]).toBeLessThan(trial({ none: true }, 80)[0]);
    });
    it('stands people who forget entries, type a 0 too many or stop for a time', () => {
        expect(trial({ rec: 0.7 }, 80)[0]).toBeLessThan(0.13);
        expect(trial({ typo: 0.02 }, 80)[0]).toBeLessThan(0.09);
        expect(trial({ gap: [40, 80] }, 80)[0]).toBeLessThan(0.1);
        expect(trial({ lit: 0 }, 80)[0]).toBeLessThan(0.1);
        expect(trial({ hours: 0 }, 80)[0]).toBeLessThan(0.12);
    });
    it('learns litres of an hour and the price of diesel', () => {
        const z = business(1234, { hours: 1, lit: 1 });
        const L = learnAll({ bores: z.bores, spend: z.spend, today: z.days });
        expect(Math.abs(known(L).litres - z.LH) / z.LH).toBeLessThan(0.18);
        expect(Math.abs(L.price - z.price)).toBeLessThan(1);
    });
    it('tells about one 0 too many and does not believe it', () => {
        const z = business(77, { daily: true });
        const good = learnAll({ bores: z.bores, spend: z.spend, today: z.days });
        const wrong = z.spend.map((e, i) => (e.g === 'food' && i > 30 && !z.done ? ((z.done = e.id), { ...e, amount: e.amount * 10 }) : e));
        const L = learnAll({ bores: z.bores, spend: wrong, today: z.days });
        expect(L.odd.map((o) => o.id)).toEqual([z.done]);
        expect(Math.abs(known(L).food - known(good).food) / known(good).food).toBeLessThan(0.05);
        // the owner said it is right: believed, not asked again
        expect(learnAll({ bores: z.bores, spend: wrong.map((e) => (e.id === z.done ? { ...e, sure: true } : e)), today: z.days }).odd).toEqual([]);
    });
    it('sees a long time with bores and no diesel', () => {
        const z = business(41, { gap: [150, 176], hours: 1 });
        const L = learnAll({ bores: z.bores, spend: z.spend.filter((e) => !(e.t >= 150 && e.t < 176)), today: z.days });
        expect(L.gaps.length).toBe(1);
        expect(L.gaps[0].from).toBeLessThanOrEqual(150);
        expect(L.gaps[0].to).toBeGreaterThanOrEqual(176);
        expect(L.gaps[0].bores).toBeGreaterThanOrEqual(3);
        expect(learnAll({ bores: z.bores, spend: business(41, { hours: 1 }).spend, today: z.days }).gaps).toEqual([]);
    });
    it('works with nothing, one bore, and strange numbers', () => {
        const a = learnAll({ today: 100 });
        const c = costOf({ ft: 500, day: 1 }, a);
        expect(c.rows.map((r) => r.g)).toEqual(['diesel', 'staff', 'food', 'tools']);
        for (const r of c.rows) { expect(r.y).toBeGreaterThan(0); expect(Number.isFinite(r.sd)).toBe(true); }
        const b = learnAll({ bores: [{ id: 1, t: 90, rig: null, ft: 400 }, { id: 2, t: 91, rig: null, ft: 0 }], spend: [{ t: 90, g: 'diesel', amount: 5 }, { t: 90, g: 'food', amount: -5 }], today: 100 });
        for (const r of costOf({ ft: 0, day: 1 }, b).rows) expect(Number.isFinite(r.y)).toBe(true);
    });
    it('is quick with many years of work', () => {
        const z = business(9, {}, 6000);
        const t = performance.now();
        learnAll({ bores: z.bores, spend: z.spend, today: z.days });
        expect(performance.now() - t).toBeLessThan(1500);
    });
});
