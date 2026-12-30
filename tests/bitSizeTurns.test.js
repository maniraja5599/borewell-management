// A bit only gets smaller, the operators take turns, and the other numbers that cannot be right (owner, 29 Dec 2026).
import { describe, it, expect } from 'vitest';
import { bitAround, cleanWork, closeAfter, mmIssue, nextMm, nextOperator, operatorStats, speedTone } from '../src/features/work/workMath.js';
import { askTwice, sameMoney, twiceText } from '../src/features/cash/cashMath.js';
import { readingFar, setReading } from '../src/features/units/unitMath.js';

const all = () => true;
let n = 0;
const bore = (day, work, over = {}) => { n += 1; return { id: `b${n}`, billNo: `RB-${100 + n}`, billDate: day, createdAt: `${day}T${String(10 + (n % 10)).padStart(2, '0')}:00:00Z`, rigId: 'r1', ...over, snapshot: { docType: 'INVOICE', drillingType: 'new', totalDepth: 600, ...(over.snapshot || {}) }, work: work && cleanWork(work) }; };
const bit = (mm, id = 'k1') => ({ bits: [{ toolId: id, mm }] });
const next = (day = '2026-12-20') => ({ id: 'now', billDate: day, createdAt: `${day}T20:00:00Z`, rigId: 'r1', snapshot: { docType: 'INVOICE', totalDepth: 600 } });
const K1 = { id: 'k1', tool: 'bit', newMm: 165, purchasedOn: '2026-12-01' };
const look = (bills, tool = K1, bill = next()) => { const a = bitAround(bills, tool, bill, all); return { a, mm: nextMm(a) }; };

describe('bit size', () => {
    it('a new bit starts at its new size; after a bore 0.5 mm less; never bigger than there', () => {
        expect(look([])).toMatchObject({ mm: 165, a: { before: { kind: 'new', mm: 165 }, top: 165 } });
        const b = bore('2026-12-10', bit(163));
        const { a, mm } = look([b]);
        expect(mm).toBe(162.5);
        expect(a.before).toMatchObject({ mm: 163, billNo: b.billNo, day: '2026-12-10', kind: 'bore' });
        expect(mmIssue(163, a)).toBeNull(); // the same size is fine
        expect(mmIssue(163.5, a)).toMatchObject({ kind: 'more', than: { mm: 163 } });
        expect(mmIssue('165', a).kind).toBe('more');
        expect(mmIssue('', a)).toBeNull();
        expect(mmIssue(150, a)).toBeNull(); // smaller is always possible
    });
    it('the latest bore counts, also on another rig; deleted bills, estimates and a hired rig do not', () => {
        const list = [bore('2026-12-12', bit(162)), bore('2026-12-10', bit(163)), bore('2026-12-15', bit(158), { deleted: true }), bore('2026-12-15', bit(157), { snapshot: { docType: 'QUOTATION' } }), bore('2026-12-16', bit(156), { hire: { id: 'h1' } }), bore('2026-12-14', bit(161, 'k2'))];
        expect(look(list).mm).toBe(161.5);
        expect(look([...list, bore('2026-12-13', bit(160), { rigId: 'r2' })]).mm).toBe(159.5);
    });
    it('a bore with no new drilling does not make it smaller', () => {
        const flush = bore('2026-12-12', bit(162), { snapshot: { drillingType: 'repair', oldBoreDepth: 600, totalDepth: 600 } });
        expect(look([flush]).mm).toBe(162);
    });
    it('an older bore typed in late stays between the bore before and the one after it', () => {
        const list = [bore('2026-12-05', bit(164)), bore('2026-12-15', bit(163.5))];
        const { a, mm } = look(list, K1, next('2026-12-10'));
        expect(mm).toBe(163.5);
        expect(mmIssue(163, a)).toMatchObject({ kind: 'less', than: { mm: 163.5 } });
        expect(mmIssue(164.5, a).kind).toBe('more');
        expect(look([bore('2026-12-05', bit(164)), bore('2026-12-15', bit(164))], K1, next('2026-12-10')).mm).toBe(164);
        expect(look([bore('2026-12-15', bit(163.5))], K1, next('2026-12-10')).mm).toBe(165); // not used before: its new size
    });
    it('two bores on one day: the earlier bill is the one before', () => {
        const a = bore('2026-12-10', bit(163), { createdAt: '2026-12-10T06:00:00Z' });
        const c = bore('2026-12-10', bit(162), { createdAt: '2026-12-10T18:00:00Z' });
        const { a: x } = look([c, a], K1, { ...next('2026-12-10'), createdAt: '2026-12-10T12:00:00Z' });
        expect([x.before.mm, x.after.mm]).toEqual([163, 162]);
    });
    it('measured since, on a rig this phone cannot see, repaired by the dealer', () => {
        const list = [bore('2026-12-10', bit(162))];
        expect(look(list, { ...K1, sharpens: [{ date: '2026-12-11', mmAfter: 161 }] })).toMatchObject({ mm: 161, a: { before: { kind: 'size' }, top: 161 } });
        const away = bitAround(list, { ...K1, away: { r9: { ft: 900, bores: 2, mm: 160, day: '2026-12-15' } } }, next(), (rig) => rig !== 'r9');
        expect(away.before).toMatchObject({ kind: 'away', mm: 160 });
        expect(nextMm(away)).toBe(159.5);
        const fixed = look(list, { ...K1, dealerLog: [{ sentOn: '2026-12-11', result: 'repaired', resultOn: '2026-12-14' }] });
        expect(fixed.a.top).toBe(165); // new buttons: up to its new size
        expect(mmIssue(164, fixed.a)).toBeNull();
        expect(mmIssue(165.5, fixed.a).kind).toBe('more');
        expect(look(list, { ...K1, newMm: null, dealerLog: [{ result: 'repaired', resultOn: '2026-12-14' }] }).a.top).toBeNull();
    });
    it('no size known: nothing is asked', () => {
        const { a, mm } = look([], { id: 'k9', tool: 'bit' });
        expect(a).toEqual({ before: null, after: null, top: null });
        expect(mm).toBeNull();
        expect(mmIssue(170, a)).toBeNull();
    });
    it('used twice in one bore: the size it came out with', () => {
        const b = bore('2026-12-10', { bits: [{ toolId: 'k1', mm: 163 }, { toolId: 'k2', mm: 165, atFt: 200 }, { toolId: 'k1', mm: 162, atFt: 400 }] });
        expect(look([b]).mm).toBe(161.5);
    });
    it('many bills: 50,000 are read fast', () => {
        const list = Array.from({ length: 50000 }, (_, i) => ({ id: `x${i}`, billNo: String(i), billDate: '2026-11-01', createdAt: '2026-11-01', snapshot: { docType: 'INVOICE', totalDepth: 500 }, work: { bits: [{ toolId: i % 40 ? `t${i % 40}` : 'k1', mm: 160 }] } }));
        const t = performance.now();
        look(list);
        expect(performance.now() - t).toBeLessThan(400);
    });
});

describe('operators', () => {
    const turn = (...ops) => ops.map((o, i) => bore(`2026-12-0${i + 1}`, Array.isArray(o) ? { operatorId: o[0], operator2Id: o[1] } : { operatorId: o }));
    it('the other one after every bore', () => {
        expect(nextOperator(turn('A'), next(), ['A', 'B'])).toBe('B');
        expect(nextOperator(turn('A', 'B'), next(), ['A', 'B'])).toBe('A');
        expect(nextOperator(turn('A', 'B', 'C'), next(), ['A', 'B', 'C'])).toBe('A');
        expect(nextOperator(turn('A', 'A'), next(), ['A', 'B'])).toBe('B');
    });
    it('after a bore of both the first one goes on, then the other', () => {
        expect(nextOperator(turn('A', 'B', ['A', 'B']), next(), ['A', 'B'])).toBe('A');
        expect(nextOperator(turn(['A', 'B'], 'A'), next(), ['A', 'B'])).toBe('B');
        expect(nextOperator(turn(['B', 'A']), next(), ['A', 'B'])).toBe('B');
        expect(nextOperator(turn('A', 'B', 'C', ['A', 'B']), next(), ['A', 'B', 'C'])).toBe('C');
    });
    it('both are kept once each, the second alone becomes the first, both get half of the bore', () => {
        expect(cleanWork({ operatorId: 'A', operator2Id: 'A' })).toMatchObject({ operatorId: 'A', operator2Id: null });
        expect(cleanWork({ operatorId: '', operator2Id: 'B' })).toMatchObject({ operatorId: 'B', operator2Id: null });
        expect(cleanWork({ operatorId: 'A', operator2Id: 'B', helperIds: ['B', 'C'] })).toMatchObject({ operator2Id: 'B', helperIds: ['C'] });
        const s = operatorStats(turn(['A', 'B']));
        expect([s.get('A').feet, s.get('B').feet]).toEqual([300, 300]);
    });
});

describe('numbers that cannot be right', () => {
    it('the hour meter of a late bore against the bore after it', () => {
        const list = [bore('2026-12-05', { compStart: 100, compEnd: 110 }), bore('2026-12-15', { compStart: 110, compEnd: 120 }), bore('2026-12-18', { compStart: 120, compEnd: 131 }), bore('2026-12-12', { compEnd: 5 }, { rigId: 'r2' })];
        expect(closeAfter(list, next('2026-12-10'))).toMatchObject({ value: 120 });
        expect(closeAfter(list, next('2026-12-20'))).toBeNull();
    });
    it('no rig drills 400 ft an hour: no "good" colour', () => {
        expect(speedTone({ hours: 0.5, perHr: 1200 })).toBe('');
        expect(speedTone({ hours: 2, perHr: 400 })).toBe('good');
    });
    it('a reading with one digit too many', () => {
        const v = { hrs: { now: 4185, on: '2026-12-01' }, km: { now: 52000, on: '2026-12-01' } };
        expect(readingFar(v, 'hrs', '41850')).toBe(true);
        expect(readingFar(v, 'hrs', 4300)).toBe(false);
        expect(readingFar({}, 'hrs', 41850)).toBe(false); // the first reading
        expect(setReading(v, 'km', 520000)).toEqual({ error: 'higher', last: 52000 });
        expect(setReading(v, 'km', 520000, { force: true }).vehicle.km.now).toBe(520000);
    });
    it('the same money twice: asked once, the next Save goes through', () => {
        const e = (over = {}) => ({ id: 'e1', type: 'expense', category: 'tools', amount: 4500, date: '2026-12-29', rigId: 'r1', holderId: 'm', holderName: 'Kumar', ...over });
        const mine = e({ id: 'e2', holderId: 'o' });
        expect(sameMoney([e()], mine)?.id).toBe('e1');
        for (const x of [{ amount: 4501 }, { date: '2026-12-28' }, { rigId: 'r2' }, { category: 'food' }, { deleted: true }, { id: 'e2' }]) expect(sameMoney([e(x)], mine)).toBeNull();
        expect(sameMoney([e({ amount: 100 })], e({ id: 'e2', amount: 100 }))).toBeNull(); // tea, twice a day
        expect(sameMoney([e({ type: 'diesel', category: undefined, amount: 0, payLater: true, dueAmount: 9000 })], e({ id: 'e2', type: 'diesel', category: undefined, amount: 9000 }))?.id).toBe('e1');
        let t = 1000;
        const ask = askTwice(() => t);
        expect(ask([e()], mine)).toBeTruthy();
        t += 200; expect(ask([e()], mine)).toBeTruthy(); // the second half of a double tap
        t += 900; expect(ask([e()], mine)).toBeNull();
        expect(ask([e()], mine)).toBeTruthy(); // a third one is asked again
        expect(twiceText(e(), 'Tools', { id: 'o' }, '2026-12-29')).toBe('Tools ₹4,500 is there already today, by Kumar. Save again only if it was paid twice.');
        expect(twiceText(e(), 'Tools', { id: 'm' }, '2026-12-30')).toBe('Tools ₹4,500 is there already for that day. Save again only if it was paid twice.');
    });
});
