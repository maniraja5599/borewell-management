// Someone or something moved between rigs (owner, 23 Dec 2026: 10 and more rigs): the owner's phone has every row,
// a manager's phone only those of their rigs. Both must show the same balance, feet and size.
import { describe, it, expect, beforeEach } from 'vitest';
import { setAccessFromServer, clearAccess, seesRig } from '../src/cloud/access.js';
import { unseen, withAway, wasOnRig, logMove, cameOn, leftOn } from '../src/cloud/moved.js';
import { ledger, markDay, rigOnDay, staffMoved, attId, byWorker, payNow, groupDays } from '../src/features/workers/attendanceMath.js';
import { movedStaff, toolAway, freshStaff, freshTools } from '../src/features/units/movedSync.js';
import { moveTool, boughtRig } from '../src/features/tools/toolsMath.js';
import { toolFeet, lifeInfo } from '../src/features/tools/toolLife.js';
import { feetSinceService, addService } from '../src/features/tools/toolCare.js';
import { toolUsage, lastMm, bitHistory, toolPoints, closeBefore, closingBefore } from '../src/features/work/workMath.js';
import { toolLimits } from '../src/features/tools/toolsMath.js';
import { compressorFromWork, compressorLeft, compressorOn, makeUnit, makeVehicle, rigCompressor, startReading } from '../src/features/units/unitMath.js';
import { boresOf, tankLevel, typedReads, readsOf } from '../src/features/stock/dieselMath.js';
import { planPull, planPush, indexLocal } from '../src/cloud/syncPlan.js';
import { repairRecord, sanitizeRecordData } from '../src/data/sanitize.js';
import { staffReport } from '../src/features/reports/reportRows.js';

const RIGS = Array.from({ length: 12 }, (_, i) => ({ id: `r${i + 1}`, name: `Rig ${i + 1}`, active: true, is_default: i === 0 }));
const as = (role, ids = null) => setAccessFromServer({ company_id: 'c', role, rigs: ids ? RIGS.filter((r) => ids.includes(r.id)) : RIGS }, 'u', 'Me');
const NOW = new Date('2026-12-23T10:00:00');
const TODAY = '2026-12-23';
/** What a manager's phone has of a list: rows of their rigs. */
const mine = (list, ids) => list.filter((x) => ids.includes(x.rigId));
beforeEach(() => clearAccess());

describe('which rigs this phone has the records of', () => {
    it('owner, office and a phone without sign-in: all; a manager: their rigs, never the office', () => {
        expect([seesRig('r1'), seesRig(null)]).toEqual([true, true]);
        as('owner'); expect([seesRig('r9'), seesRig(null)]).toEqual([true, true]);
        as('office'); expect([seesRig('r9'), seesRig(null)]).toEqual([true, true]);
        as('manager', ['r2', 'r3']); expect([seesRig('r2'), seesRig('r3'), seesRig('r1'), seesRig(null)]).toEqual([true, true, false, false]);
    });
    it('totals of rigs that are not seen, broken values left out', () => {
        const rec = { rigId: 'r2', away: { r1: { bal: 5 }, office: { bal: 7 }, r2: { bal: 1 }, r4: 'x', r5: null } };
        as('manager', ['r2']);
        expect(unseen(rec)).toEqual([{ bal: 5, rig: 'r1' }, { bal: 7, rig: 'office' }]);
        as('owner'); expect(unseen(rec)).toEqual([]);
        for (const bad of [null, {}, { away: 'x' }, { away: [] }]) expect(unseen(bad, () => false)).toEqual([]);
    });
    it('writing them again: own rigs from the rows, the others kept, nothing changed = the same record', () => {
        const rec = { id: 1, rigId: 'r2', away: { r1: { bal: 5, day: 'd' }, r9: { bal: 7 } } };
        const sees = (id) => id !== 'r9';
        expect(withAway(rec, [['r1', { day: 'd', bal: 5 }]], sees)).toBe(rec);
        expect(withAway(rec, [['r1', { bal: 6 }], ['r2', { bal: 1 }]], sees)).toEqual({ id: 1, rigId: 'r2', away: { r1: { bal: 6 }, r9: { bal: 7 } } });
        expect(withAway(rec, [['r1', null]], sees).away).toEqual({ r9: { bal: 7 } });
        expect(withAway({ id: 1, rigId: 'r2', away: { r1: { bal: 5 } } }, [], () => true)).toEqual({ id: 1, rigId: 'r2' });
        const plain = { id: 2, rigId: 'r2' };
        expect(withAway(plain, [], sees)).toBe(plain);
    });
});

describe('staff on another rig', () => {
    const ravi = { id: 'w1', name: 'Ravi', type: 'operator', rigId: 'r1', status: 'active', joinedOn: '2026-12-01', createdAt: '2026-12-01T04:00:00Z', wages: [{ from: '2026-12-01', perDay: 800 }], opening: { amount: 1000, date: '2026-12-01' } };
    const att = (day, status, rigId) => ({ id: attId('w1', day), workerId: 'w1', date: day, status, rigId });
    const money = (id, type, amount, date, rigId) => ({ id, type, amount, date, rigId, workerId: 'w1', createdAt: `${date}T05:00:00Z` });

    it('from today: yesterday was the last day on the old rig; a wrong tap put right leaves no trace', () => {
        const a = staffMoved(ravi, { ...ravi, rigId: 'r10' }, NOW);
        expect(a.rigLog).toEqual([{ rigId: 'r1', until: '2026-12-22' }]);
        expect([rigOnDay(a, '2026-12-22'), rigOnDay(a, TODAY), rigOnDay(a, '2026-11-01')]).toEqual(['r1', 'r10', 'r1']);
        expect(staffMoved(a, { ...a, rigId: 'r7' }, NOW).rigLog).toEqual([{ rigId: 'r1', until: '2026-12-22' }]);
        expect('rigLog' in staffMoved(a, { ...a, rigId: 'r1' }, NOW)).toBe(false);
        const office = staffMoved(a, { ...a, rigId: null }, new Date('2026-12-28T10:00:00'));
        expect(office.rigLog).toEqual([{ rigId: 'r1', until: '2026-12-22' }, { rigId: 'r10', until: '2026-12-27' }]);
        expect([rigOnDay(office, '2026-12-27'), rigOnDay(office, '2026-12-28')]).toEqual(['r10', null]);
        expect(staffMoved(ravi, { ...ravi, name: 'Ravi K' }, NOW).rigLog).toBeUndefined();
    });
    it('added today on the wrong rig: put right without a log, past days go to the right rig', () => {
        const w = { ...ravi, createdAt: NOW.toISOString() };
        const b = staffMoved(w, { ...w, rigId: 'r2' }, NOW);
        expect(b.rigLog).toBeUndefined();
        expect(markDay(b, '2026-12-20', 'present', { now: NOW }).record.rigId).toBe('r2');
    });
    it('a day marked later goes to the rig of that day', () => {
        const a = staffMoved(ravi, { ...ravi, rigId: 'r10' }, NOW);
        expect(markDay(a, '2026-12-22', 'half', { now: NOW }).record.rigId).toBe('r1');
        expect(markDay(a, TODAY, 'present', { now: NOW }).record.rigId).toBe('r10');
    });
    it('the new manager sees the same balance as the owner: one line "Before this rig"', () => {
        const attendance = [att('2026-12-20', 'present', 'r1'), att('2026-12-21', 'half', 'r1'), att(TODAY, 'present', 'r1')];
        const cash = [money('c1', 'advance', 5000, '2026-12-19', 'r1'), money('c2', 'wage', 300, '2026-12-21', 'r1')];
        const m = movedStaff(ravi, { ...ravi, rigId: 'r10' }, { attendance, cash, now: NOW, sees: () => true });
        // today's mark went along, the days before stay
        expect(m.attendance.map((a) => a.rigId)).toEqual(['r1', 'r1', 'r10']);
        expect(m.worker.away).toEqual({ r1: { bal: 800 + 400 - 5000 - 300, day: '2026-12-21' } });
        const rows = [...m.attendance, att('2026-12-24', 'present', 'r10')];
        const paid = [...cash, money('c3', 'wage', 100, '2026-12-24', 'r10')];
        as('owner');
        const owner = ledger(m.worker, rows, paid, { until: '2026-12-31' });
        expect(owner.lines.some((l) => l.kind === 'moved')).toBe(false);
        as('manager', ['r10']);
        const boss = ledger(m.worker, mine(rows, ['r10']), mine(paid, ['r10']), { until: '2026-12-31' });
        expect(boss.balance).toBe(owner.balance);
        const line = boss.lines.find((l) => l.kind === 'moved');
        expect(line).toMatchObject({ date: '2026-12-21', amount: 4100, sign: -1 });
        expect(boss.lines[0].after).toBe(owner.balance);
        expect([boss.earned, boss.advances, boss.moved]).toEqual([1600, 1000, -4100]); // the old advance of the form is on the record itself
        expect(payNow(m.worker, mine(rows, ['r10']), mine(paid, ['r10']), '2026-12-31').owesUs).toBe(-owner.balance);
        // a month that starts later does not count it again
        expect(ledger(m.worker, mine(rows, ['r10']), [], { from: '2026-12-23', until: '2026-12-31' }).moved).toBe(0);
        expect(groupDays(boss.lines).map((l) => l.kind)).toEqual(['wage', 'days', 'moved', 'opening']);
        // report of that manager: the balance is right, the line says what it is
        const rep = staffReport({ workers: [m.worker], attendance: mine(rows, ['r10']), cash: mine(paid, ['r10']), worker: 'w1' }, { from: '2026-12-01', to: '2026-12-31' });
        expect(rep.rows.some((r) => r.includes('Before this rig: advance ₹4,100'))).toBe(true);
        expect(rep.foot.at(-1)).toBe(owner.balance);
    });
    it('salary still open goes along too; settled = no line; a rig in between that nobody of the new rig sees', () => {
        const cash = []; const attendance = [att('2026-12-20', 'present', 'r1'), att('2026-12-21', 'present', null)];
        const m = movedStaff({ ...ravi, opening: null }, { ...ravi, opening: null, rigId: 'r10' }, { attendance, cash, now: NOW, sees: () => true });
        expect(m.attendance).toBe(null);
        expect(m.worker.away).toEqual({ r1: { bal: 800, day: '2026-12-20' }, office: { bal: 800, day: '2026-12-21' } });
        as('manager', ['r10']);
        const l = ledger(m.worker, [], [], { until: TODAY });
        expect([l.balance, l.lines.length, l.lines[0].date, l.lines[0].sign]).toEqual([1600, 1, '2026-12-21', 1]);
        as('manager', ['r10', 'r1']);
        expect(ledger(m.worker, mine(attendance, ['r1']), [], { until: TODAY }).balance).toBe(1600);
        const settled = movedStaff({ ...ravi, opening: null }, { ...ravi, opening: null, rigId: 'r10' }, { attendance: attendance.slice(0, 1), cash: [money('c', 'wage', 800, '2026-12-20', 'r1')], now: NOW });
        expect(settled.worker.away).toBeUndefined();
    });
    it('later changes on the old rig: the owner\'s phone writes it again, a manager keeps what they cannot see', () => {
        const attendance = [att('2026-12-20', 'present', 'r1')];
        const w = { ...ravi, rigId: 'r10', rigLog: [{ rigId: 'r1', until: '2026-12-22' }], away: { r1: { bal: 800, day: '2026-12-20' } } };
        as('owner');
        expect(freshStaff([w], attendance, [])).toBe(null);
        const late = [money('c9', 'advance', 500, '2026-12-22', 'r1')];
        expect(freshStaff([w, { id: 'w2', rigId: 'r1' }], attendance, late)[0].away).toEqual({ r1: { bal: 300, day: '2026-12-22' } });
        expect('away' in freshStaff([w], [], [])[0]).toBe(false); // every old row deleted
        as('manager', ['r10', 'r11']);
        expect(freshStaff([w], [], [])).toBe(null);
        expect(freshStaff([{ ...w, rigId: 'r10' }], [att('2026-12-23', 'present', 'r11')], [])[0].away).toEqual({ r1: { bal: 800, day: '2026-12-20' }, r11: { bal: 800, day: '2026-12-23' } });
        // rows from before the move of an older app version (no log): the totals are made too
        as('owner');
        expect(freshStaff([{ ...ravi, rigId: 'r10' }], attendance, [])[0].away).toEqual({ r1: { bal: 800, day: '2026-12-20' } });
    });
    it('100 people, 36,000 days: quick', () => {
        as('owner');
        const people = Array.from({ length: 100 }, (_, i) => ({ ...ravi, id: `p${i}`, rigId: `r${(i % 12) + 1}` }));
        const days = people.flatMap((p, i) => Array.from({ length: 360 }, (_, d) => ({ id: `${p.id}_${d}`, workerId: p.id, date: `2026-${String((d % 12) + 1).padStart(2, '0')}-${String((d % 28) + 1).padStart(2, '0')}`, status: 'present', rigId: i % 10 ? p.rigId : 'r1' })));
        const t = Date.now();
        expect(freshStaff(people, days, []).filter((p) => p.away)).toHaveLength(8); // of the 10 with days on Rig 1, two are on Rig 1 now
        expect(Date.now() - t).toBeLessThan(400);
        expect(byWorker(days, [])('p1')[0]).toHaveLength(360);
    });
});

describe('a bit or hammer on another rig', () => {
    const bill = (n, day, rigId, ft, bits = 'b1', mm = 160, extra = {}) => ({ id: `x${n}`, billNo: `A-${n}`, billDate: day, createdAt: `${day}T0${n % 10}:00:00Z`, rigId, snapshot: { docType: 'INVOICE', totalDepth: ft }, work: { bits: [{ toolId: bits, mm }], hammerId: 'h1', ...extra } });
    const bills = [
        bill(1, '2026-12-02', 'r1', 500, 'b1', 165), bill(2, '2026-12-05', 'r1', 400, 'b1', 163), bill(3, '2026-12-06', 'r10', 700, 'other', 164),
        bill(4, '2026-12-12', 'r1', 300, 'b1', 162), bill(5, '2026-12-14', 'r10', 600, 'b1', 161)
    ];
    const bit = { id: 'b1', tool: 'bit', size: '6.5', code: 'K1', rigId: 'r1', status: 'active', purchasedOn: '2026-12-01', newMm: 165 };
    const ham = { id: 'h1', tool: 'hammer', size: '6.5', rigId: 'r1', status: 'active', purchasedOn: '2026-12-01' };
    const onRig = (b, t) => wasOnRig(t, b.rigId, b.billDate);
    const move = (t, to = 'r10', date = '2026-12-13', list = bills) => { const r = moveTool(t, { rigId: to, date }, NOW); return withAway(r.tool, toolAway(r.tool, list, () => true), () => true); };

    it('the new manager sees the same feet, bores and size as the owner', () => {
        as('owner');
        const t = move(bit);
        expect(t.away).toEqual({ r1: { ft: 1200, bores: 3, since: 1200, mm: 162, day: '2026-12-12' } });
        const all = toolFeet([t], bills, { sameRig: onRig })[t.id];
        expect(all).toEqual({ feet: 1800, bores: 4 });
        expect(lastMm(t, toolUsage(bills))).toBe(161);
        as('manager', ['r10']);
        const here = mine(bills, ['r10']);
        expect(toolFeet([t], here, { sameRig: onRig })[t.id]).toEqual(all);
        expect(lifeInfo(t, [t], toolFeet([t], here, { sameRig: onRig }), toolLimits({})).used).toBe(1800);
        expect(lastMm(t, toolUsage(here))).toBe(161);
        expect(lastMm(t, toolUsage([]))).toBe(162); // before its first bore on the new rig
        expect(lastMm({ ...t, sharpens: [{ date: '2026-12-13', mmAfter: 162.5 }] }, toolUsage([]))).toBe(162.5);
        const h = bitHistory(t, toolPoints(here)[t.id]);
        expect(h.map((e) => e.kind)).toEqual(['bought', 'away', 'moved', 'point']);
        expect(h[1]).toMatchObject({ ft: 1200, bores: 3, mm: 162 });
        expect([h[3].n, h[3].change]).toEqual([4, -1]);
        expect(boughtRig(t)).toBe('r1');
    });
    it('hammer: feet after the service count, a service on the new rig starts from 0', () => {
        as('owner');
        const served = addService(ham, { date: '2026-12-05', parts: ['Piston'] }, NOW).tool;
        const t = move(served);
        expect(t.away.r1).toMatchObject({ ft: 1200, since: 300 });
        expect(feetSinceService(t, bills, { sameRig: onRig })).toBe(900);
        as('manager', ['r10']);
        const here = mine(bills, ['r10']);
        expect(feetSinceService(t, here, { sameRig: onRig })).toBe(900);
        const again = addService(t, { date: '2026-12-14', parts: ['Chuck'] }, NOW).tool;
        expect(feetSinceService(again, here, { sameRig: onRig })).toBe(0);
        const never = move(ham);
        expect(feetSinceService(never, here, { sameRig: onRig })).toBe(1800);
    });
    it('three rigs, and back: each phone counts its own rows and the totals of the others', () => {
        as('owner');
        const a = move(bit);
        const all = [...bills, bill(6, '2026-12-20', 'r5', 200, 'b1', 160)];
        const b = move(a, 'r5', '2026-12-18', all);
        expect(Object.keys(b.away).sort()).toEqual(['r1', 'r10']);
        expect(b.rigLog).toHaveLength(2);
        for (const [role, ids] of [['owner', null], ['manager', ['r5']], ['manager', ['r5', 'r1']], ['manager', ['r5', 'r10', 'r2']]]) {
            as(role, ids);
            expect(toolFeet([b], ids ? mine(all, ids) : all, { sameRig: onRig })[b.id]).toEqual({ feet: 2000, bores: 5 });
        }
        as('owner');
        const back = move(b, 'r1', '2026-12-22', all);
        expect(Object.keys(back.away).sort()).toEqual(['r10', 'r5']);
        as('manager', ['r1']);
        expect(toolFeet([back], mine(all, ['r1']), { sameRig: onRig })[back.id]).toEqual({ feet: 2000, bores: 5 });
    });
    it('a bill of the old rig changed later: written again; a tool that never moved is left alone', () => {
        as('owner');
        const t = move(bit);
        expect(freshTools([t, ham], bills)).toBe(null);
        const more = bills.map((b) => (b.id === 'x4' ? { ...b, snapshot: { ...b.snapshot, totalDepth: 350 } } : b));
        expect(freshTools([t, ham], more)[0].away.r1.ft).toBe(1250);
        expect(freshTools([t, ham], more)[1]).toBe(ham);
        as('manager', ['r10']);
        expect(freshTools([t], mine(more, ['r10']))).toBe(null);
    });
});

describe('a vehicle on another rig', () => {
    const veh = (id, type, rigId, extra = {}) => ({ id, type, rigId, createdAt: '2026-01-01T00:00:00Z', ...extra });
    it('the move is kept on the vehicle, other changes keep it', () => {
        const a = makeVehicle({ rigId: 'r5' }, { existing: veh('v1', 'support', 'r1'), now: NOW }).vehicle;
        expect(a.rigLog).toEqual([{ rigId: 'r1', until: TODAY }]);
        expect(cameOn(a)).toBe(TODAY);
        expect(leftOn(a, 'r1')).toBe(TODAY);
        expect(makeVehicle({ number: 'TN45AB1234' }, { existing: a, now: NOW }).vehicle.rigLog).toEqual(a.rigLog);
        expect(makeVehicle({ rigId: 'r1' }, { existing: a, now: NOW }).vehicle.rigLog).toBeUndefined();
        expect(makeVehicle({ rigId: 'r1', type: 'support' }, { now: NOW }).vehicle.rigLog).toBeUndefined();
        expect(logMove({ rigId: 'r1', rigLog: Array.from({ length: 25 }, (_, i) => ({ rigId: `z${i}`, until: `2026-01-${String(i + 1).padStart(2, '0')}` })) }, 'r2', TODAY)).toHaveLength(20);
    });
    it('another compressor came: Start is its own hour meter, not the close of the one before', () => {
        const old = veh('c1', 'compressor', 'r5', { hrs: { now: 2400, on: '2026-12-20', src: 'work' } });
        const came = veh('c2', 'compressor', 'r5', { createdAt: '2026-05-01T00:00:00Z', hrs: { now: 1100, on: '2026-12-21', src: 'work' }, rigLog: [{ rigId: 'r1', until: '2026-12-21' }] });
        expect(rigCompressor([old, came], 'r5').id).toBe('c2');
        expect(rigCompressor([old], 'r5').id).toBe('c1');
        const last = { value: 2400, day: '2026-12-20' };
        expect(startReading(came, last, '2026-12-22')).toBe(1100);
        expect(startReading(came, last, '2026-12-19')).toBe(2400); // a bill of before the move
        expect(startReading(came, { value: 1108, day: '2026-12-22' }, '2026-12-23')).toBe(1108); // the next bore: as always
        expect(startReading(came, null, '2026-12-22')).toBe(1100);
        expect(startReading(old, last, '2026-12-22')).toBe(2400);
        expect(startReading(null, last, '2026-12-22')).toBe(2400);
        expect(startReading(null, null, '2026-12-22')).toBe(null);
        expect(startReading({ ...came, hrs: undefined }, last, '2026-12-22')).toBe(''); // no reading: type it
    });
    it('a bore typed in late: the compressor of that day, never the one that came after it', () => {
        const c1 = veh('c1', 'compressor', 'r9', { hrs: { now: 5200, on: '2026-12-18', src: 'work' }, rigLog: [{ rigId: 'r5', until: '2026-12-10' }] });
        const c2 = veh('c2', 'compressor', 'r5', { hrs: { now: 4000, on: '2026-12-09', src: 'work' }, rigLog: [{ rigId: 'r1', until: '2026-12-10' }] });
        const all = [c1, c2, veh('s1', 'support', 'r5')];
        expect(compressorOn(all, 'r5', '2026-12-09').id).toBe('c1');
        expect(compressorOn(all, 'r5', '2026-12-10').id).toBe('c2'); // the day it came: the new one
        expect(compressorOn(all, 'r5', '2026-12-12').id).toBe('c2');
        expect(compressorOn(all, 'r1', '2026-12-05').id).toBe('c2');
        expect(compressorOn(all, 'r1', '2026-12-12')).toBe(null);
        // the close of an old bore (5,150) does not go on the meter of the one that is here now (4,000)
        const late = compressorFromWork(all, 'r5', 5150, { now: NOW, day: '2026-12-09' });
        expect([late.vehicle.id, late.changed]).toEqual(['c1', false]);
        expect(compressorFromWork(all, 'r5', 4011, { now: NOW, day: '2026-12-12' }).vehicle).toMatchObject({ id: 'c2', hrs: { now: 4011 } });
        // a manager's phone does not have c1 any more: nothing is changed and no new compressor is made
        expect(compressorFromWork([c2], 'r5', 5150, { now: NOW, day: '2026-12-09' })).toEqual({ vehicle: null, changed: false, created: false });
        expect(compressorFromWork([], 'r5', 5150, { now: NOW, day: '2026-12-09' }).created).toBe(true); // a rig that never had one: made, as always
    });
    it('the compressor went away and none came: the next Start is typed, not taken from the old one', () => {
        const c1 = veh('c1', 'compressor', 'r5', { hrs: { now: 5200, on: '2026-12-18', src: 'work' } });
        const extra = veh('c0', 'compressor', 'r5', { createdAt: '2026-06-01T00:00:00Z' });
        const [unit] = compressorLeft([c1, makeUnit('r5', { answers: { readings: 'week' } }, null, NOW)], c1, NOW);
        expect(unit).toMatchObject({ id: 'unit_r5', rigId: 'r5', unit: true, answers: { readings: 'week' }, compLeft: TODAY });
        expect(makeUnit('r5', { readLater: '2026-12-30' }, unit, NOW).compLeft).toBe(TODAY); // other changes keep it
        expect(compressorLeft([c1, extra], extra, NOW)).toEqual([]); // the second one went: the first still counts
        expect(compressorLeft([veh('s1', 'support', 'r5')], veh('s1', 'support', 'r5'), NOW)).toEqual([]);
        const last = { value: 5200, day: '2026-12-18' };
        const next = '2026-12-30';
        expect(startReading(null, last, next, TODAY)).toBe('');
        expect(startReading(null, last, '2026-12-18', TODAY)).toBe(5200); // a bore of before
        const made = compressorFromWork([unit], 'r5', 120, { now: NOW, day: next, id: 'c9' });
        expect([made.created, made.vehicle.hrs.now]).toEqual([true, 120]);
        expect(startReading(made.vehicle, { value: 120, day: next }, '2026-12-31', TODAY)).toBe(120);
        // sold, and a new one typed in with its own meter
        expect(startReading(veh('c5', 'compressor', 'r5', { hrs: { now: 12, on: TODAY } }), last, next, TODAY)).toBe(12);
        // late bore of before it went, on a phone that cannot see it: no new compressor
        expect(compressorFromWork([unit], 'r5', 5190, { now: NOW, day: '2026-12-18' })).toEqual({ vehicle: null, changed: false, created: false });
    });
    it('the close before a bill, with its day', () => {
        const b = (id, day, end) => ({ id, billDate: day, createdAt: `${day}T01:00:00Z`, rigId: 'r5', work: { compEnd: end } });
        const list = [b('a', '2026-12-01', 10), b('b', '2026-12-05', 20)];
        expect(closeBefore(list, b('n', '2026-12-06', null))).toEqual({ value: 20, day: '2026-12-05' });
        expect(closingBefore(list, b('n', '2026-12-03', null))).toBe(10);
        expect(closeBefore(list, b('n', '2026-11-03', null))).toBe(null);
    });
    it('tank: bores of the rig it was on that day; how full it was goes along and does not teach the use', () => {
        const inv = (id, day, rigId, h) => ({ id, billDate: day, createdAt: `${day}T06:00:00Z`, rigId, snapshot: { docType: 'INVOICE', totalDepth: 500 }, work: { compStart: 0, compEnd: h } });
        const bills = [inv('a', '2026-12-02', 'r1', 10), inv('b', '2026-12-03', 'r5', 10), inv('c', '2026-12-12', 'r1', 10), inv('d', '2026-12-13', 'r5', 10)];
        const v = veh('v1', 'support', 'r5', { tank: { size: 3000, warn: { by: 'pct', v: 20 }, feeds: 'compressor' }, rigLog: [{ rigId: 'r1', until: '2026-12-10' }] });
        const on = (rig, day) => wasOnRig(v, rig, day);
        expect(boresOf(bills, { rigId: 'r5', rigOf: (b) => b.rigId, on }).map((b) => b.day)).toEqual(['2026-12-02', '2026-12-13']);
        expect(boresOf(bills, { rigId: 'r5', rigOf: (b) => b.rigId }).map((b) => b.day)).toEqual(['2026-12-03', '2026-12-13']);
        const cash = [{ id: 'f', type: 'diesel', vehicleId: 'v1', date: '2026-12-01', litres: 2000, createdAt: '2026-12-01T01:00:00Z', rigId: 'r1' }];
        const owner = tankLevel(v, { cash, bores: boresOf(bills, { rigId: 'r5', rigOf: (b) => b.rigId, on }), today: '2026-12-14', startPerHr: 62 });
        expect(owner.level).toBe(2000 - 620 * 2);
        // the new manager has neither the fill nor the old bore: the level at the move makes it right
        const w = { ...v, tankReads: [{ day: '2026-12-10', at: '2026-12-10T10:00:00Z', litres: 1380, moved: true }] };
        const seen = tankLevel(w, { cash: [], bores: boresOf(mine(bills, ['r5']), { on }), today: '2026-12-14', startPerHr: 62 });
        expect(seen.level).toBe(owner.level);
        expect([readsOf(w).length, typedReads(w).length, seen.lastRead.moved]).toEqual([1, 0, true]);
    });
});

describe('the old rig\'s phone', () => {
    const local = (kind, name, rec) => indexLocal({ [name]: [rec] });
    it('a "moved" line takes it off the list, also with an unsent change; bills and money typed there are kept', () => {
        for (const [kind, name] of [['worker', 'workers'], ['tool', 'tools'], ['vehicle', 'vehicles'], ['attendance', 'attendance']]) {
            const idx = local(kind, name, { id: 'x', n: 2 });
            const row = { kind, id: 'x', deleted: true, data: { moved: true } };
            const p = planPull([row], idx, { [`${kind}:x`]: 'older' });
            expect(p.apply).toMatchObject([{ kind, id: 'x', deleted: true }]);
            expect(p.synced[`${kind}:x`]).toBe(null);
            expect(p.conflicts).toEqual([]);
            // not sent up again afterwards
            expect(planPush(indexLocal({}), {})).toEqual([]);
            // a normal delete with an unsent change: as before, the phone's copy stays
            expect(planPull([{ ...row, data: {} }], idx, { [`${kind}:x`]: 'older' }).keepLocal).toBe(1);
        }
        for (const [kind, name] of [['bill', 'history'], ['cash', 'cash']]) expect(planPull([{ kind, id: 'x', deleted: true, data: { moved: true } }], local(kind, name, { id: 'x', n: 2 }), { [`${kind}:x`]: 'older' }).keepLocal).toBe(1);
    });
    it('damaged values in these fields never stop a screen', () => {
        expect(repairRecord('workers', { id: 'w', rigLog: 'x', away: 'y', own: null, tankReads: {} })).toMatchObject({ rigLog: [], own: [], tankReads: [] });
        expect(repairRecord('tools', { id: 't', rigLog: [null, { rigId: 'r1', until: '2026-12-01' }], pauses: 5 })).toMatchObject({ rigLog: [{ rigId: 'r1', until: '2026-12-01' }], pauses: [] });
        const id = '3f1b0c52-1111-4222-8333-444455556666';
        const clean = sanitizeRecordData('worker', { id: 'w', rigId: id, rigLog: [{ rigId: id, until: '2026-12-01' }], away: { [id]: { bal: -5, day: '2026-12-01' } } });
        expect(clean).toEqual({ id: 'w', rigId: id, rigLog: [{ rigId: id, until: '2026-12-01' }], away: { [id]: { bal: -5, day: '2026-12-01' } } });
    });
});
