import { describe, it, expect } from 'vitest';
import { adjustState, whyNote, WHY } from '../src/ui/adjustMath.js';
import { isChange } from '../src/ui/viewOnly.js';
import { addRead, dropRead, readsOf, tankLevel, boresOf, fillsOf, useRate } from '../src/features/stock/dieselMath.js';
import { takeBack, isUndone } from '../src/features/stock/adjustStock.js';
import { stockSummary, makeStockEntry } from '../src/features/stock/stockMath.js';
import { itemStock, makeItemEntry } from '../src/features/stock/otherStockMath.js';
import { toolFeet, feetBefore } from '../src/features/tools/toolLife.js';
import { feetSinceService } from '../src/features/tools/toolCare.js';
import { toolAway } from '../src/features/units/movedSync.js';
import { addFeetFix, dropFeetFix } from '../src/features/tools/toolAdjust.js';
import { fixEntry } from '../src/features/cash/cashAdjust.js';
import { cashBook, cashMonth, dayBook, entryLine, entryTitle, holders, pendingHandovers, spendSummary } from '../src/features/cash/cashMath.js';
import { holderFacts } from '../src/features/home/homePay.js';
import { repairRecord } from '../src/data/sanitize.js';

describe('the number typed in Adjust', () => {
    it('says how much less or more', () => {
        expect(adjustState({ was: 152, typed: '120', max: 400 })).toEqual({ kind: 'change', was: 152, real: 120, diff: -32 });
        expect(adjustState({ was: 152, typed: '152' }).kind).toBe('same');
        expect(adjustState({ was: 152, typed: '' }).kind).toBe('empty');
        expect(adjustState({ was: 152, typed: 'abc' }).kind).toBe('empty');
        expect(adjustState({ was: null, typed: '90' })).toEqual({ kind: 'first', was: null, real: 90, diff: 0 });
        expect(adjustState({ was: 10, typed: '-4' }).real).toBe(0);
        expect(adjustState({ was: 10, typed: '999', max: 400 }).real).toBe(400);
        expect(adjustState({ was: 10, typed: '7.9', whole: true }).real).toBe(7);
    });
    it('pipes are kept in feet; a cut piece stays', () => {
        const pack = { of: 20 };
        expect(adjustState({ was: 600, typed: '28', pack })).toMatchObject({ real: 560, diff: -40 });
        expect(adjustState({ was: 250, typed: '12', pack }).kind).toBe('same'); // 12 pipes + 10 ft
        expect(adjustState({ was: 250, typed: '11', pack })).toMatchObject({ real: 230, diff: -20 });
        expect(adjustState({ was: -30, typed: '5', pack })).toMatchObject({ real: 100, diff: 130 }); // bills used more than there was
        expect(adjustState({ was: 250, typed: '240' })).toMatchObject({ real: 240, diff: -10 }); // typed in feet
    });
    it('keeps the reason with the note', () => {
        expect(whyNote('Leak or spill')).toBe('Leak or spill');
        expect(whyNote('Leak or spill', '  near   the filter ')).toBe('Leak or spill: near the filter');
        expect(whyNote('', 'first count')).toBe('first count');
        for (const list of Object.values(WHY)) expect(list.at(-1)).toBe('Not sure');
    });
    it('a view-only person never sees the button', () => {
        expect(isChange('Adjust')).toBe(true);
        expect(isChange('Adjust cash')).toBe(true);
    });
});

describe('diesel', () => {
    const rig = { id: 'v', type: 'rig', rigId: 'r1' };
    const B = (day) => ({ id: `b${day}`, billDate: day, createdAt: `${day}T12:00:00Z`, snapshot: { docType: 'INVOICE', totalDepth: 300 } });
    const D = (id, day, litres) => ({ id, type: 'diesel', date: day, createdAt: `${day}T06:00:00Z`, vehicleId: 'v', litres });
    const fix = { was: 152, why: 'Leak or spill', note: 'Leak or spill: pipe', by: { id: 'u1', name: 'Mani' } };
    it('keeps what the app said, why and who; Undo takes only that one away', () => {
        const a = addRead(rig, 200, { now: new Date('2026-12-05T09:00:00Z'), day: '2026-12-05' }).vehicle;
        const b = addRead(a, 120, { now: new Date('2026-12-06T09:00:00Z'), day: '2026-12-06', fix }).vehicle;
        expect(b.tankReads[1]).toEqual({ day: '2026-12-06', at: '2026-12-06T09:00:00.000Z', litres: 120, was: 152, why: 'Leak or spill', note: 'Leak or spill: pipe', by: { id: 'u1', name: 'Mani' } });
        expect(readsOf(b)[1]).toMatchObject({ was: 152, why: 'Leak or spill' });
        expect(readsOf(a)[0]).not.toHaveProperty('why');
        expect(tankLevel(b, {}).level).toBe(120);
        expect(tankLevel(dropRead(b, b.tankReads[1].at), {}).level).toBe(200);
    });
    it('a leak does not count as diesel the bores used', () => {
        const fills = fillsOf([D('1', '2026-12-01', 300), D('2', '2026-12-05', 300)], 'v');
        const bores = boresOf([B('2026-12-02'), B('2026-12-03')]);
        const read = (why) => readsOf(addRead(rig, 100, { now: new Date('2026-12-04T09:00:00Z'), day: '2026-12-04', fix: { was: 200, why } }).vehicle);
        expect(useRate(fills, bores, { reads: [] }).perBore).toBe(150);
        expect(useRate(fills, bores, { reads: read('Leak or spill') }).perBore).toBe(100); // 300 − 100 leaked
        expect(useRate(fills, bores, { reads: read('Not sure') }).perBore).toBe(150);
    });
    it('a fill that was not entered was used by the bores', () => {
        const reads = readsOf({ tankReads: [{ day: '2026-12-01', at: '2026-12-01T09:00:00Z', litres: 300 }, { day: '2026-12-02', at: '2026-12-02T09:00:00Z', litres: 350, was: 150, why: 'Fill not entered' }, { day: '2026-12-04', at: '2026-12-04T09:00:00Z', litres: 200, was: 200, why: 'Not sure' }] });
        // 300 + 200 (the fill) − 200 = 300 L over 2 bores
        expect(useRate([], boresOf([B('2026-12-01'), B('2026-12-03')]), { reads }).perBore).toBe(150);
    });
});

describe('pipes and items', () => {
    const open = makeStockEntry({ type: 'opening', date: '2026-12-01', casing1Pipes: 30, casing2Pipes: 5 }).entry;
    const adj = { ...makeStockEntry({ type: 'adjust', date: '2026-12-02', casing1Ft: -40, note: 'Lost' }).entry, id: 'x', fix: { was: 600, now: 560, why: 'Lost' } };
    const ft = (list) => stockSummary({ entries: list }).casing1.balance;
    it('Undo gives the old count back: removed for the owner, 0 and hidden for a manager', () => {
        expect(ft([adj, open])).toBe(560);
        expect(takeBack([adj, open], 'x', true)).toEqual([open]);
        const m = takeBack([adj, open], 'x', false);
        expect(ft(m)).toBe(600);
        expect(m).toHaveLength(2);
        expect(isUndone(m[0])).toBe(true);
    });
    it('the same for an item', () => {
        const o = makeItemEntry({ kind: 'opening', name: 'End cap', qty: 15, day: '2026-12-01' }).entry;
        const a = { ...makeItemEntry({ kind: 'adjust', name: 'End cap', qty: -5, day: '2026-12-02' }).entry, id: 'y' };
        expect(itemStock({ entries: [a, o] })[0].balance).toBe(10);
        expect(itemStock({ entries: takeBack([a, o], 'y', false) })[0].balance).toBe(15);
    });
});

describe('feet of a bit or hammer', () => {
    const bill = (day, depth) => ({ id: day, billDate: day, createdAt: `${day}T10:00:00Z`, snapshot: { docType: 'INVOICE', totalDepth: depth, pvc7Length: 0 } });
    const bills = [bill('2026-12-02', 400), bill('2026-12-10', 600)];
    const ham = { id: 'h', tool: 'hammer', size: '6.5', purchasedOn: '2026-12-01', status: 'active' };
    const feet = (t) => toolFeet([t], bills)[t.id].feet;
    const fixed = (t, real, why, now) => addFeetFix(t, { was: feet(t), real, why }, new Date(now));
    it('the feet it ran before are added once, bills go on adding, Undo takes them off', () => {
        const r = fixed(ham, 5000, 'Used before the app', '2026-12-12T10:00:00Z');
        expect(r.tool.feetFix[0]).toMatchObject({ ft: 4000, was: 1000, now: 5000, day: '2026-12-12' });
        expect(feet(r.tool)).toBe(5000);
        expect(feetBefore(r.tool)).toBe(4000);
        expect(toolFeet([r.tool], [...bills, bill('2026-12-14', 300)]).h.feet).toBe(5300);
        expect(feet(dropFeetFix(r.tool, r.id))).toBe(1000);
    });
    it('never below 0', () => {
        const r = fixed(ham, 200, 'Not sure', '2026-12-12T10:00:00Z');
        expect(feet(r.tool)).toBe(200);
        expect(toolFeet([r.tool], []).h.feet).toBe(0);
    });
    it('the service reminder: feet from before the app are not "since the last service"', () => {
        const served = { ...ham, services: [{ id: 's', date: '2026-12-05', parts: ['Piston'] }] };
        expect(feetSinceService(served, bills)).toBe(600);
        expect(feetSinceService(fixed(served, 5000, 'Used before the app', '2026-12-12T10:00:00Z').tool, bills)).toBe(600);
        expect(feetSinceService(fixed(served, 1500, 'Used on another rig', '2026-12-12T10:00:00Z').tool, bills)).toBe(1100);
        expect(feetSinceService(fixed(ham, 5000, 'Used before the app', '2026-12-12T10:00:00Z').tool, bills)).toBe(5000); // never served
    });
    it('a move to another rig does not count them twice', () => {
        const t = { ...fixed(ham, 5000, 'Used before the app', '2026-12-12T10:00:00Z').tool, rigId: 'r2', rigLog: [{ rigId: 'r1', until: '2026-12-13' }] };
        const old = bills.map((b) => ({ ...b, rigId: 'r1' }));
        expect(toolAway(t, old, () => true)[0][1].ft).toBe(1000);
    });
    it('a broken feetFix from an old backup does not crash', () => {
        expect(toolFeet([{ ...ham, feetFix: 'x' }], bills).h.feet).toBe(1000);
        expect(repairRecord('tools', { ...ham, feetFix: 'x' }).feetFix).toEqual([]);
    });
});

describe('cash in hand', () => {
    const ravi = { id: 'u2', name: 'Ravi' };
    const own = { id: 'u1', name: 'Mani' };
    const at = new Date('2026-12-29T10:00:00Z');
    const base = [{ id: 'a', type: 'in', from: 'owner', amount: 52000, date: '2026-12-20', holderId: 'u2', holderName: 'Ravi', rigId: 'r1' }];
    const less = fixEntry({ was: 52000, real: 50500, why: 'Short', rigId: 'r1' }, ravi, own, at).entry;
    const more = fixEntry({ was: 52000, real: 53000, why: 'Extra', rigId: 'r1' }, ravi, own, at).entry;
    it('the balance becomes what was counted', () => {
        expect(cashBook([less, ...base], [], 'u2')).toMatchObject({ balance: 50500, fixed: -1500, received: 52000, handedOver: 0, pending: 0 });
        expect(cashBook([more, ...base], [], 'u2')).toMatchObject({ balance: 53000, fixed: 1000, received: 52000 });
        expect(holders([less, ...base], [])[0]).toMatchObject({ id: 'u2', balance: 50500 });
        expect(fixEntry({ was: 10, real: 10, why: 'Short' }, ravi, own).error).toMatch(/same/);
    });
    it('an older app version, which does not know fix, counts the same cash', () => {
        const old = ({ fix, by, ...e }) => e;
        expect(cashBook([old(less), ...base], [], 'u2').balance).toBe(50500);
        expect(cashBook([old(more), ...base], [], 'u2').balance).toBe(53000);
    });
    it('it is never an expense, never "gave back", and nothing waits for Received', () => {
        const list = [less, more, ...base];
        expect(spendSummary(list, {}).total).toBe(0);
        expect(pendingHandovers(list)).toEqual([]);
        expect(holderFacts([less], []).get('u2').gave).toBe('');
        expect(cashMonth([less, ...base], [], 'u2', '2026-12')).toMatchObject({ given: 52000, back: 0, fixed: -1500, balance: 50500 });
        expect(dayBook([less, ...base], [], 'u2', '2026-12-29')).toMatchObject({ start: 52000, got: 0, spent: 0, fixed: -1500, end: 50500 });
    });
    it('says what it was in words', () => {
        expect(entryTitle(less)).toBe('Cash adjusted · Short');
        expect(entryLine(less)).toBe('₹52,000 → ₹50,500 · by Mani');
        const n = fixEntry({ was: 52000, real: 50500, why: 'Short', note: whyNote('Short', 'tea money') }, ravi, own, at).entry;
        expect(entryLine(n)).toBe('₹52,000 → ₹50,500 · tea money · by Mani');
    });
});
