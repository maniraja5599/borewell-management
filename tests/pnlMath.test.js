import { describe, it, expect } from 'vitest';
import { makeBook, pnlFor, about, byDepth, whyLow, usualOf, tryPrice, questions, selfCheck, ymdOfNo, dayNo } from '../src/features/money/pnlMath.js';
import { moneyFor } from '../src/features/money/moneyMath.js';
import { business } from './helpers-business.mjs';

const T = '2026-12-31';
let n = 0;
const bill = (date, ft, total, more = {}, snap = {}) => ({ id: more.id || `b${++n}`, billDate: date, createdAt: `${date}T10:00:00Z`, custName: 'Ravi', rigId: 'r1', ...more, snapshot: { docType: 'INVOICE', grandTotal: total, totalDepth: ft, ...snap } });
const cash = (type, date, amount, more = {}) => ({ id: `c${++n}`, type, date, amount, createdAt: `${date}T10:00:00Z`, ...more });
const dec = (d) => d.startsWith('2026-12');
const book = (x) => makeBook({ today: T, defaultRig: 'r1', ...x });

describe('one bore', () => {
    const b1 = bill('2026-12-29', 600, 75000, { id: 'A', agent: { commission: 3000 }, work: { compStart: 100, compEnd: 105 } }, { pvc7Length: 40, pvc7Cost: 16800 });
    const stock = [{ id: 's1', type: 'purchase', date: '2026-11-01', casing1Ft: 400, casing1Pipes: 20, cost1: 6000, pipeFt: 20 }, { id: 's2', type: 'purchase', date: '2026-12-30', casing1Ft: 400, cost1: 9000, pipeFt: 20 }];
    const workers = [{ id: 'w1', type: 'operator', rigId: 'r1', wages: [{ from: '2026-01-01', perDay: 1200 }] }, { id: 'w2', type: 'helper', rigId: 'r1', wages: [{ from: '2026-01-01', perDay: 800 }] }];
    const attendance = [{ workerId: 'w1', date: '2026-12-29', status: 'present' }, { workerId: 'w2', date: '2026-12-29', status: 'half' }, { workerId: 'w1', date: '2026-12-28', status: 'present' }];
    const c = [cash('expense', '2026-12-29', 650, { category: 'food', rigId: 'r1' }), cash('diesel', '2026-12-29', 9200, { litres: 100, rigId: 'r1' })];
    const bk = book({ bills: [b1], stock, workers, attendance, cash: c });
    const l = bk.lines.get('A');
    const row = (g, x = l) => x.rows.find((r) => r.g === g);
    it('takes its own entries where they are there', () => {
        expect(row('pipes')).toMatchObject({ y: 12000, own: true, src: 'paid', ft: 40 }); // the price paid before that day, not the later one
        expect(row('staff')).toMatchObject({ y: 1600, src: 'attendance' });
        expect(row('food')).toMatchObject({ y: 650, src: 'entries' });
        expect(row('agent')).toMatchObject({ y: 3000, src: 'bill' });
        expect(row('diesel').src).toBe('hours');
        expect(row('tools').src).toBe('start');
    });
    it('adds up, with a range and what an hour gave', () => {
        expect(l.cost).toBe(l.rows.reduce((t, r) => t + r.y, 0));
        expect(l.profit).toBe(75000 - l.cost);
        expect(l.low).toBeLessThan(l.profit); expect(l.high).toBeGreaterThan(l.profit);
        expect(l.hours).toBe(5); expect(l.perHour).toBeCloseTo(l.profit / 5);
        expect(l.rows.map((r) => r.y)).toEqual([...l.rows.map((r) => r.y)].sort((a, b) => b - a));
    });
    it('the pencil wins on every line, 0 too, and the bill never changes', () => {
        const before = JSON.stringify(b1);
        const x = book({ bills: [b1], stock, workers, attendance, cash: c, fixes: { A: { diesel: 30000, pipes: 10000, tools: 4000, staff: 5000, food: 0, agent: 1000 } } }).lines.get('A');
        expect(['diesel', 'pipes', 'tools', 'staff', 'food', 'agent'].map((g) => row(g, x).y)).toEqual([30000, 10000, 4000, 5000, 0, 1000]);
        expect(x.rows.every((r) => r.src === 'you')).toBe(true);
        expect(x.profit).toBe(25000);
        expect(JSON.stringify(b1)).toBe(before);
    });
    it('GST is not income, a re-bore counts its new feet, two bores of a day share the staff', () => {
        const g = bill('2026-12-29', 600, 118000, { id: 'G' }, { gstEnabled: true, gstAmount: 18000 });
        const r = bill('2026-12-29', 700, 50000, { id: 'R' }, { drillingType: 'repair', oldBoreDepth: 500 });
        const k = book({ bills: [g, r], workers, attendance });
        expect(k.lines.get('G').income).toBe(100000);
        expect(k.lines.get('R').ft).toBe(200);
        expect(row('staff', k.lines.get('G')).y).toBe(800);
    });
    it('learns from the pencil for the next bores', () => {
        const old = Array.from({ length: 6 }, (_, i) => bill(`2026-12-0${i + 1}`, 600, 70000, { id: `o${i}`, work: { compStart: 0, compEnd: 5 } }));
        const next = bill('2026-12-29', 600, 70000, { id: 'N', work: { compStart: 0, compEnd: 5 } });
        const fixes = Object.fromEntries(old.map((o) => [o.id, { diesel: 50000 }]));
        expect(row('diesel', book({ bills: [...old, next], fixes }).lines.get('N')).y).toBeGreaterThan(1.12 * row('diesel', book({ bills: [...old, next] }).lines.get('N')).y);
    });
});

describe('the month', () => {
    const bills = [bill('2026-12-05', 600, 80000), bill('2026-12-15', 500, 60000), bill('2026-11-15', 500, 60000), bill('2026-12-16', 500, 99999, {}, { docType: 'QUOTATION' }), bill('2026-12-17', 500, 90000, { hire: { id: 'h', cost: 70000, pipeCost: 2000 } })];
    const c = [cash('expense', '2026-12-10', 62000, { category: 'loan_emi', rigId: 'r1' }), cash('expense', '2026-12-11', 5000, { category: 'spares', rigId: 'r1' }), cash('expense', '2026-12-12', 8000, { category: 'vehicle_papers', rigId: 'r1' }),
        cash('expense', '2026-12-13', 700, { category: 'recharge' }), cash('expense', '2026-12-13', 40000, { category: 'casing_pipes', rigId: 'r1' }), cash('expense', '2026-12-14', 9000, { category: 'rig_hire' }), cash('diesel', '2026-12-14', 18400, { litres: 200, rigId: 'r1' })];
    const bk = book({ bills, cash: c });
    const m = pnlFor(bk, { on: dec });
    it('is its bores less what belongs to no bore', () => {
        expect(m.lines).toHaveLength(2);
        expect(m.more.map((x) => [x.key, x.amount])).toEqual([['emi', 62000], ['papers', 8000], ['service', 5000], ['other', 700]]);
        expect(m.hire).toBe(18000);
        expect(m.profit).toBe(m.earned + 18000 - 75700);
        expect(m.earned).toBe(m.lines.reduce((t, l) => t + l.profit, 0));
        expect(m.used.reduce((t, x) => t + x.amount, 0)).toBe(m.lines.reduce((t, l) => t + l.cost, 0));
    });
    it('costs and groups add up to billed less profit', () => {
        expect(m.spent).toBe(m.billed - m.gst - m.profit);
        expect(m.groups.reduce((t, g) => t + g.amount, 0)).toBe(m.spent);
        expect(m.paidOut).toBe(moneyFor({ bills, cash: c, on: dec, defaultRig: 'r1' }).spent);
    });
    it('one rig: only its own, no office money, no hired rig', () => {
        const r = pnlFor(bk, { on: dec, rig: 'r1' });
        expect(r.hire).toBe(0); expect(r.more.map((x) => x.key)).toEqual(['emi', 'papers', 'service']);
        expect(pnlFor(bk, { on: dec, rig: 'r2' })).toMatchObject({ profit: 0, earned: 0 });
    });
    it('staff on days without a bore and office staff are in the month, not in a bore', () => {
        const workers = [{ id: 'w1', type: 'operator', rigId: 'r1', wages: [{ from: '2026-01-01', perDay: 1000 }] }, { id: 'o1', type: 'office', rigId: null, wages: [{ from: '2026-01-01', perDay: 500 }] }];
        const days = ['2026-12-05', '2026-12-15', '2026-12-20', '2026-11-15'];
        const attendance = days.flatMap((date) => workers.map((w) => ({ workerId: w.id, date, status: 'present' })));
        const x = pnlFor(book({ bills, workers, attendance, cash: [cash('wage', '2026-12-31', 3000, { workerId: 'w1', rigId: 'r1' })] }), { on: dec });
        expect(Object.fromEntries(x.more.map((y) => [y.key, y.amount]))).toMatchObject({ idle: 1000, office: 1500 });
        expect(x.used.find((g) => g.g === 'staff').amount).toBe(2000);
    });
});

describe('the other pages', () => {
    const z = business(12, { daily: true, hours: 1 });
    const from = dayNo(T) - z.days;
    const bills = z.bores.map((b) => bill(ymdOfNo(from + b.t), b.ft, Math.round(b.ft * 110), { id: b.id, work: b.hrs ? { compStart: 0, compEnd: b.hrs } : undefined }));
    const entries = z.spend.map((e) => (e.g === 'diesel' ? cash('diesel', ymdOfNo(from + e.t), e.amount, { litres: e.litres, rigId: 'r1' }) : e.g === 'staff' ? cash('wage', ymdOfNo(from + e.t), e.amount, { rigId: 'r1' }) : cash('expense', ymdOfNo(from + e.t), e.amount, { category: e.g === 'food' ? 'food' : 'bit_buy', rigId: 'r1' })));
    const input = { bills, cash: entries, today: T, defaultRig: 'r1' };
    const bk = makeBook(input);
    it('is near the truth of a made-up business', () => {
        const real = z.bores.reduce((t, b) => t + Object.values(b.T).reduce((x, y) => x + y, 0), 0);
        const said = [...bk.lines.values()].reduce((t, l) => t + l.cost, 0);
        expect(Math.abs(said - real) / real).toBeLessThan(0.07);
    });
    it('checks itself a month back', () => {
        const s = selfCheck(input);
        expect(s.bores).toBeGreaterThan(3); expect(s.off).toBeLessThan(25);
        expect(selfCheck({ bills: [], cash: [], today: T })).toBe(null);
    });
    it('depth, the low ones, a price', () => {
        const all = [...bk.lines.values()];
        expect(byDepth(all).reduce((t, x) => t + x.n, 0)).toBe(all.length);
        const u = usualOf(bk); expect(u.ft % 50).toBe(0); expect(Math.abs(u.rate - 110)).toBeLessThanOrEqual(5);
        const t = tryPrice(bk, { ft: 500, pipe: 40, rate: 100, sell: 400, perFt: 20 });
        expect(t.cost).toBe(t.rows.reduce((x, r) => x + r.y, 0));
        expect(tryPrice(bk, { ft: 500, pipe: 40, rate: t.low, sell: 400 }).profit).toBeGreaterThanOrEqual(0);
        expect(tryPrice(bk, { ft: 500, pipe: 40, rate: t.low - 1, sell: 400 }).profit).toBeLessThan(0);
        expect(t.usual).toBe(t.low + 20);
        for (const l of all.filter((x) => x.profit < 0)) expect(whyLow(l, bk.L)).not.toBe('');
    });
    it('asks about a wrong entry until the owner answers', () => {
        const wrong = entries.map((e, i) => (e.category === 'food' && i > entries.length - 12 && !input.w ? ((input.w = e.id), { ...e, amount: e.amount * 10 }) : e));
        const q = questions(makeBook({ ...input, cash: wrong })).filter((x) => x.kind === 'high');
        expect(q).toHaveLength(1); expect(q[0]).toMatchObject({ entry: input.w, g: 'food' });
        expect(questions(makeBook({ ...input, cash: wrong, ok: { [q[0].id]: 1 } })).filter((x) => x.kind === 'high')).toHaveLength(0);
    });
    it('about: never an exact number', () => { expect([about(17432), about(-17432), about(1234), about(40), about(0)]).toEqual([17500, -17500, 1200, 0, 0]); });
    it('nothing at all, and broken records', () => {
        const e = book({});
        expect(pnlFor(e, { on: dec })).toMatchObject({ profit: 0, billed: 0, lines: [] });
        expect(usualOf(e)).toMatchObject({ ft: 500, rate: 100 }); expect(questions(e)).toEqual([]);
        expect(() => pnlFor(book({ bills: [null, {}, bill('bad', 1, 1), bill('2026-12-01', 'x', 'y')], cash: [null, {}, cash('diesel', '2026-12-01', 'z')], tools: [null, {}], stock: [null, {}], workers: [null], attendance: [null, {}] }), { on: dec })).not.toThrow();
    });
});

describe('a pipe price that cannot be true', () => {
    const pipes = (id, cost1) => ({ id, type: 'purchase', date: '2026-12-01', casing1Ft: 400, casing1Pipes: 20, cost1, pipeFt: 20 });
    const b = bill('2026-12-20', 500, 70000, { id: 'P' }, { pvc7Length: 40, pvc7Cost: 16800 });
    const cost = (x) => x.lines.get('P').rows.find((r) => r.g === 'pipes').y;
    it('the price of the whole load, or of one foot: left out and asked', () => {
        for (const [paid, high] of [[120000, true], [300, false]]) {
            const x = book({ bills: [b], stock: [pipes('s', paid)] });
            expect(cost(x)).toBeCloseTo(0.72 * 16800, 0);
            expect(questions(x)).toContainEqual(expect.objectContaining({ kind: 'pipe', id: 'pipe:s', amount: paid, high }));
        }
    });
    it('a usual price is used, and one the owner said yes to as well', () => {
        expect(cost(book({ bills: [b], stock: [pipes('s', 6000)] }))).toBe(12000);
        const x = book({ bills: [b], stock: [pipes('s', 30000)], ok: { 'pipe:s': 1 } });
        expect(cost(x)).toBe(60000); expect(questions(x).filter((q) => q.kind === 'pipe')).toEqual([]);
    });
});
