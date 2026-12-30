// Expenses month by month and year by year (owner, 30 Dec 2026): src/features/cash/spendPeriods.js
import { describe, expect, it } from 'vitest';
import { addMonths, byMonth, lastDay, spanOf, spendOf, stepKey, titleOf } from '../src/features/cash/spendPeriods.js';

const e = (date, amount, x = {}) => ({ id: `${date}${amount}${x.type || ''}`, type: 'expense', category: 'tea', categoryLabel: 'Tea', amount, date, holderId: 'a', rigId: 'r1', ...x });
const TODAY = '2026-12-30';

describe('months and years', () => {
    it('steps over the year, knows the last day', () => {
        expect([addMonths('2026-12', 1), addMonths('2026-01', -1), addMonths('2026-06', -18)]).toEqual(['2027-01', '2025-12', '2024-12']);
        expect([lastDay('2028-02'), lastDay('2026-02'), lastDay('2026-12')]).toEqual([29, 28, 31]);
        expect([stepKey('year', '2026', -1), stepKey('month', '2026-01', -1), titleOf('month', '2026-12'), titleOf('year', '2026')]).toEqual(['2025', '2025-12', 'December 2026', '2026']);
    });
    it('a running month is compared with the same days of the month before', () => {
        expect(spanOf('month', '2026-12', '2026-12-12').before).toEqual({ key: '2026-11', start: '2026-11-01', end: '2026-11-12', till: '2026-11-12' });
        expect(spanOf('month', '2026-12', TODAY).before).toEqual({ key: '2026-11', start: '2026-11-01', end: '2026-11-30', till: '' }); // November is over by then
        expect(spanOf('month', '2027-03', '2027-03-30').before.end).toBe('2027-02-28');
        expect(spanOf('month', '2026-11', TODAY).before).toEqual({ key: '2026-10', start: '2026-10-01', end: '2026-10-31', till: '' });
        expect(spanOf('month', '2027-02', '2027-02-28').before).toMatchObject({ end: '2027-01-31', till: '' }); // the last day: the whole month
        expect(spanOf('year', '2026', TODAY).before).toEqual({ key: '2025', start: '2025-01-01', end: '2025-12-30', till: '2025-12-30' });
        expect(spanOf('year', '2025', TODAY).before.till).toBe('');
    });
});

describe('spendOf', () => {
    const list = [e('2026-12-01', 100), e('2026-12-20', 4000, { type: 'diesel', litres: 40, category: undefined }), e('2026-12-20', 1000, { type: 'advance', workerId: 'w' }), e('2026-12-05', 50, { holderId: 'b' }),
        e('2026-11-02', 900), e('2026-11-30', 7), e('2025-12-31', 60), e('2026-12-20', 9999, { type: 'in' }), e('2026-12-21', 5555, { type: 'handover' }), e('2026-12-09', 77, { deleted: true })];
    it('a month: total, the month before, where it went, every day', () => {
        const d = spendOf(list, { view: 'month', key: '2026-12', today: TODAY });
        expect([d.sum.total, d.sum.count, d.before.total]).toEqual([5150, 4, 907]);
        expect(d.sum.byCategory.map((c) => [c.key, c.amount])).toEqual([['diesel', 4000], ['wages', 1000], ['tea', 150]]);
        expect(d.parts).toHaveLength(31);
        expect(d.parts.reduce((t, x) => t + x.amount, 0)).toBe(d.sum.total);
        expect(d.top).toEqual({ key: '2026-12-20', amount: 5000 });
        expect(d.first).toBe('2025-12');
    });
    it('a year: only months with something, the latest first; adds up to the total', () => {
        const d = spendOf(list, { view: 'year', key: '2026', today: TODAY });
        expect(d.parts).toEqual([{ key: '2026-12', amount: 5150, count: 4 }, { key: '2026-11', amount: 907, count: 2 }]);
        expect([d.sum.total, d.before.total, d.first, d.top.key]).toEqual([6057, 0, '2025', '2026-12']); // 31 Dec 2025 is after "till 30 Dec"
    });
    it('one person: only their own lines', () => {
        const d = spendOf(list, { view: 'month', key: '2026-12', today: TODAY, holderId: 'b' });
        expect([d.sum.total, d.sum.count, d.top.key, d.first]).toEqual([50, 1, '2026-12-05', '2026-12']);
    });
    it('stock moved between rigs: in the total of the rig, in its day, never in what one person spent', () => {
        const mv = [...list, e('2026-12-03', 700, { type: 'move' }), e('2026-12-04', -300, { type: 'move' })];
        const d = spendOf(mv, { view: 'month', key: '2026-12', today: TODAY });
        expect([d.sum.total, d.sum.moved, d.parts[2].amount, d.parts[3].amount]).toEqual([5550, 400, 700, -300]);
        expect(d.parts.reduce((t, x) => t + x.amount, 0)).toBe(d.sum.total);
        expect(spendOf(mv, { view: 'month', key: '2026-12', today: TODAY, holderId: 'a' }).sum.total).toBe(5100);
    });
    it('nothing entered, broken lines', () => {
        const d = spendOf([null, { type: 'expense' }, e('', 5), e('x', 5)], { view: 'month', key: '2026-12', today: TODAY });
        expect([d.sum.total, d.top, d.first, byMonth(null).size]).toEqual([0, null, '', 0]);
    });
    it('30,000 lines of 10 rigs are quick', () => {
        const big = Array.from({ length: 30000 }, (_, i) => e(`${2024 + (i % 3)}-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`, (i % 90) + 1, { id: String(i), category: `c${i % 60}` }));
        const t = Date.now(); spendOf(big, { view: 'year', key: '2026', today: TODAY }); spendOf(big, { view: 'month', key: '2026-12', today: TODAY });
        expect(Date.now() - t).toBeLessThan(600);
    });
});
