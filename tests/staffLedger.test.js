// Staff ledger page (22 Dec 2026, canvas L1): weeks of work as one line, and lists split by worker once.
import { describe, it, expect } from 'vitest';
import { byWorker, groupDays, halfDays, ledger } from '../src/features/workers/attendanceMath.js';

const w = { id: 'w1', name: 'Ravi', type: 'helper', wage: 800, wageType: 'day', status: 'active' };
const day = (date, status = 'present', workerId = 'w1') => ({ id: `${workerId}_${date}`, workerId, date, status });

describe('staff ledger lines', () => {
    const att = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-21'].map((d) => day(d)).concat(day('2026-12-17', 'half'), day('2026-12-18', 'absent'));
    const cash = [{ id: 'a', type: 'advance', workerId: 'w1', amount: 2000, date: '2026-12-16' }];
    it('one line per week (Mon to Sun), money keeps its own line, the newest is the balance now', () => {
        const all = ledger(w, att, cash, { until: '2026-12-22' });
        const g = groupDays(all.lines);
        expect(g.map((x) => x.kind)).toEqual(['days', 'days', 'advance', 'days']);
        expect(g[0]).toMatchObject({ from: '2026-12-21', to: '2026-12-21', days: 1 });
        expect(g[1]).toMatchObject({ from: '2026-12-17', to: '2026-12-18', days: 0.5, count: { half: 1, absent: 1 } });
        expect(g[3]).toMatchObject({ from: '2026-12-14', to: '2026-12-16', days: 3 });
        expect(g[0].after).toBe(all.balance);
        const sum = g.reduce((s, x) => s + (x.kind === 'days' ? x.amount : -x.amount), 0);
        expect(sum).toBe(all.balance);
    });
    it('half days are written ½; nothing in = nothing out', () => {
        expect([6.5, 0.5, 3, 0].map(halfDays)).toEqual(['6½', '½', '3', '0']);
        expect(groupDays(null)).toEqual([]);
    });
    it('split by worker gives the same balance as the whole list; 200 people × 1 year stays quick', () => {
        const people = Array.from({ length: 200 }, (_, i) => ({ ...w, id: `w${i}` }));
        const big = [];
        for (const p of people) for (let d = 0; d < 365; d++) big.push(day(new Date(Date.UTC(2026, 0, 1 + d)).toISOString().slice(0, 10), d % 7 ? 'present' : 'absent', p.id));
        const money = people.map((p, i) => ({ id: `m${i}`, type: 'wage', workerId: p.id, amount: 500, date: '2026-03-01' }));
        const t = performance.now();
        const of = byWorker(big, money);
        const bal = people.map((p) => ledger(p, ...of(p.id), { until: '2026-12-31' }).balance);
        expect(performance.now() - t).toBeLessThan(2500);
        expect(bal[7]).toBe(ledger(people[7], big, money, { until: '2026-12-31' }).balance);
    });
    it('broken rows are left out', () => {
        const of = byWorker([null, {}, day('2026-12-01')], [null, { type: 'advance' }, { type: 'diesel', workerId: 'w1', amount: 5 }]);
        expect(of('w1')[0]).toHaveLength(1);
        expect(of('w1')[1]).toEqual([]);
        expect(of('nobody')).toEqual([[], []]);
    });
});
