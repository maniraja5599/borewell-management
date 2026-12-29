import { describe, it, expect } from 'vitest';
import {
    RIG_TANK, tankOf, feedsOf, warnLitres, cleanTank, dieselBill, fillsOf, boresOf, useRate,
    tankLevel, tankRoom, dieselMonths, notMarked, addRead, readsOf, lastDieselRate, dieselFollow, rateFar
} from '../src/features/stock/dieselMath.js';
import { makeEntry } from '../src/features/cash/cashMath.js';

const rig = { id: 'v_rig', rigId: 'r1', type: 'rig' };
const sup = { id: 'v_sup', rigId: 'r1', type: 'support', tank: { size: 3000, warn: { by: 'l', v: 500 }, feeds: 'compressor' } };
const D = (id, date, litres, vehicleId, t = '10:00') => ({ id, type: 'diesel', date, litres, rate: 94.5, amount: Math.round(litres * 94.5), vehicleId, rigId: 'r1', createdAt: `${date}T${t}:00Z` });
const B = (date, start, end, ft = 500, t = '18:00') => ({ id: `b${date}${t}`, rigId: 'r1', billDate: date, createdAt: `${date}T${t}:00Z`, snapshot: { docType: 'INVOICE', totalDepth: ft }, work: start === null ? null : { compStart: start, compEnd: end } });

describe('tank', () => {
    it('rig lorry starts at 400 L, others only when typed, bikes never', () => {
        expect(tankOf(rig).size).toBe(RIG_TANK);
        expect(tankOf({ id: 'x', type: 'support' })).toBeNull();
        expect(tankOf(sup)).toEqual({ size: 3000, warn: { by: 'l', v: 500 }, feeds: 'compressor' });
        expect(tankOf({ id: 'b', type: 'bike', tank: { size: 10 } })).toBeNull();
        expect(tankOf(rig).warn).toEqual({ by: 'pct', v: 20 });
    });
    it('what the tank runs', () => {
        expect(feedsOf(rig)).toBe('self');
        expect(feedsOf({ type: 'support' })).toBe('compressor');
        expect(feedsOf({ type: 'support', tank: { feeds: 'self' } })).toBe('self');
    });
    it('warn level in % or litres', () => {
        expect(warnLitres(tankOf(rig))).toBe(80);
        expect(warnLitres(tankOf(sup))).toBe(500);
    });
    it('cleanTank checks the vehicle page', () => {
        expect(cleanTank({ size: '' })).toEqual({ tank: null });
        expect(cleanTank({ size: '3,000', warnBy: 'pct', warnV: 10, feeds: 'self' }, { type: 'support' })).toEqual({ tank: { size: 3000, warn: { by: 'pct', v: 10 }, feeds: 'self' } });
        expect(cleanTank({ size: 400, warnBy: 'pct', warnV: 15 }, { type: 'rig' }).tank.warn.v).toBe(20);
        expect(cleanTank({ size: 400, warnBy: 'l', warnV: 500 }, { type: 'rig' }).error).toMatch(/less than the tank/);
        expect(cleanTank({ size: 400, warnBy: 'l', warnV: 60 }, { type: 'rig' }).tank).toEqual({ size: 400, warn: { by: 'l', v: 60 }, feeds: 'self' });
        expect(cleanTank({ size: 5 }).error).toMatch(/litres/);
        expect(cleanTank({ size: 300, feeds: 'self' }, { type: 'compressor' }).tank.feeds).toBe('compressor');
    });
});

describe('money', () => {
    it('discount per litre: only the net goes to Expenses', () => {
        expect(dieselBill(2000, 94.5, 1.5)).toEqual({ gross: 189000, off: 3000, pay: 186000, perL: 93 });
        const r = makeEntry({ type: 'diesel', litres: 2000, rate: 94.5, disc: 1.5, vehicleId: 'v_sup', date: '2026-12-10', rigId: 'r1' }, { now: new Date('2026-12-15T10:00:00Z') });
        expect(r.entry.amount).toBe(186000);
        expect(r.entry.disc).toBe(1.5);
        expect(r.entry.vehicleId).toBe('v_sup');
        expect(makeEntry({ type: 'diesel', litres: 10, rate: 90, disc: 95 }).error).toMatch(/discount/);
        const plain = makeEntry({ type: 'diesel', litres: 10, rate: 90, date: '2026-12-10' }, { now: new Date('2026-12-15T10:00:00Z') }).entry;
        expect(plain.disc).toBeUndefined();
        expect(plain.vehicleId).toBeUndefined();
        expect(plain.amount).toBe(900);
    });
});

describe('level', () => {
    const bores = boresOf([
        B('2026-12-02', 100, 104), B('2026-12-03', 104, 110), B('2026-12-05', 110, 114),
        B('2026-12-08', 114, 120), B('2026-12-09', null, null)
    ]);
    it('bores: hours from the hour meter, none when not noted', () => {
        expect(bores.map((b) => b.hours)).toEqual([4, 6, 4, 6, null]);
        expect(boresOf([{ ...B('2026-12-02', 1, 2), snapshot: { docType: 'QUOTATION' } }])).toEqual([]);
    });
    it('no fill yet → none; one fill → learning', () => {
        expect(tankLevel(sup, { cash: [], bores }).state).toBe('none');
        const one = tankLevel(sup, { cash: [D('d1', '2026-12-10', 2000, 'v_sup')], bores, today: '2026-12-15' });
        expect(one.state).toBe('learning');
        expect(one.level).toBe(2000);
        expect(one.boresLeft).toBeNull();
    });
    it('compressor tank: litres per hour from fill to fill', () => {
        // 1,000 L in on 1 Dec, 20 hrs of bores, then 1,000 L more on 9 Dec morning → 50 L/hr.
        const cash = [D('d1', '2026-12-01', 1000, 'v_sup'), D('d2', '2026-12-09', 1000, 'v_sup', '06:00')];
        const r = useRate(fillsOf(cash, 'v_sup'), bores, { feeds: 'compressor', today: '2026-12-15' });
        expect(r.perHr).toBe(50);
        expect(r.avgHrs).toBe(5);
        const lv = tankLevel(sup, { cash, bores, today: '2026-12-15' });
        // 1000 − (4+6+4+6)×50 = 0 → +1000 → 9 Dec bore without a reading = avg 5 hrs (250) → 750
        expect(lv.level).toBe(750);
        expect(lv.since).toBe(1);
        expect(lv.state).toBe('ok');
        expect(lv.boresLeft).toBe(3);
    });
    it('rig lorry: litres per bore, capped at the tank size, low below the warn level', () => {
        const cash = [D('d1', '2026-12-01', 300, 'v_rig'), D('d2', '2026-12-07', 300, 'v_rig')];
        const lv = tankLevel(rig, { cash, bores, today: '2026-12-15' });
        expect(lv.rate.perBore).toBe(100);
        // 300 − 300 = 0 → +300 → 2 bores = 100 → low (below 80? no: 100)
        expect(lv.level).toBe(100);
        expect(lv.state).toBe('ok');
        const lv2 = tankLevel(rig, { cash, bores: [...bores, ...boresOf([B('2026-12-10', 120, 125)])], today: '2026-12-15' });
        expect(lv2.level).toBe(0);
        expect(lv2.state).toBe('low');
        expect(tankLevel(rig, { cash: [D('a', '2026-12-01', 900, 'v_rig')], bores: [] }).level).toBe(400);
    });
    it('learning with bores after the fill → level not known', () => {
        const lv = tankLevel(sup, { cash: [D('d1', '2026-12-04', 1000, 'v_sup')], bores, today: '2026-12-15' });
        expect(lv.state).toBe('learning');
        expect(lv.level).toBeNull();
    });
    it('room for a new fill and the over-tank warning', () => {
        const cash = [D('d1', '2026-12-01', 300, 'v_rig'), D('d2', '2026-12-07', 300, 'v_rig')];
        const lv = tankLevel(rig, { cash, bores, today: '2026-12-15' });
        expect(tankRoom(lv, 250)).toEqual({ room: 300, over: false });
        expect(tankRoom(lv, 400)).toEqual({ room: 300, over: true });
        expect(tankRoom({ tank: null }, 999).over).toBe(false);
        // editing an entry leaves itself out
        expect(tankLevel(rig, { cash, bores, skipId: 'd2', today: '2026-12-15' }).state).toBe('learning');
    });
});

describe('months and not marked', () => {
    it('per month: litres, bores, per bore, per hour', () => {
        const fills = fillsOf([D('d1', '2026-12-01', 1000, 'v_sup'), D('d0', '2026-11-20', 500, 'v_sup')], 'v_sup');
        const bores = boresOf([B('2026-12-02', 0, 10), B('2026-12-03', 10, 20), B('2026-11-21', 0, 5)]);
        const m = dieselMonths(fills, bores, { today: '2026-12-15', months: 2, feeds: 'compressor' });
        expect(m[0]).toEqual({ month: '2026-12', litres: 1000, bores: 2, hours: 20, perBore: 500, perHr: 50 });
        expect(m[1]).toEqual({ month: '2026-11', litres: 500, bores: 1, hours: 5, perBore: 500, perHr: 100 });
    });
    it('old diesel without a vehicle', () => {
        const cash = [D('a', '2026-12-01', 10, undefined), D('b', '2026-12-01', 10, 'v_rig'), { ...D('c', '2026-12-01', 10, undefined), rigId: 'r2' }];
        expect(notMarked(cash, 'r1').map((e) => e.id)).toEqual(['a']);
        // a deleted vehicle's diesel is "Not marked" too
        expect(notMarked(cash, 'r1', new Set(['v_other'])).map((e) => e.id)).toEqual(['a', 'b']);
    });
});

describe('Tank now (typed by hand)', () => {
    const bores = boresOf([B('2026-12-02', 100, 104), B('2026-12-03', 104, 110), B('2026-12-05', 110, 114), B('2026-12-08', 114, 120)]);
    const cash = [D('d1', '2026-12-01', 300, 'v_rig'), D('d2', '2026-12-04', 300, 'v_rig')];
    it('checks the litres', () => {
        expect(addRead(rig, '').error).toMatch(/litres/);
        expect(addRead(rig, 500).error).toMatch(/holds 400 L/);
        const r = addRead(rig, '250', { now: new Date('2026-12-06T09:00:00Z'), day: '2026-12-06' });
        expect(r.vehicle.tankReads).toEqual([{ day: '2026-12-06', at: '2026-12-06T09:00:00.000Z', litres: 250 }]);
        expect(readsOf(r.vehicle)[0].litres).toBe(250);
    });
    it('sets the level at that moment; bores after it count down', () => {
        // learned 150 L per bore (300 L for 2 bores); level without the reading: 0 + 300 − 150 − 150 = 0
        expect(tankLevel(rig, { cash, bores, today: '2026-12-15' }).level).toBe(0);
        const v = addRead(rig, 250, { now: new Date('2026-12-06T09:00:00Z'), day: '2026-12-06' }).vehicle;
        const lv = tankLevel(v, { cash, bores, today: '2026-12-15' });
        expect(lv.level).toBe(100); // 250 − 150 (8 Dec)
        expect(lv.since).toBe(1);
        expect(lv.lastRead.litres).toBe(250);
    });
    it('makes a level known again while still learning', () => {
        const one = [D('d1', '2026-12-01', 300, 'v_rig')];
        expect(tankLevel(rig, { cash: one, bores, today: '2026-12-15' }).level).toBeNull();
        const v = addRead(rig, 60, { now: new Date('2026-12-09T09:00:00Z'), day: '2026-12-09' }).vehicle;
        const lv = tankLevel(v, { cash: one, bores, today: '2026-12-15' });
        expect(lv.level).toBe(60);
        expect(lv.state).toBe('low'); // below 80 L (20 %)
        expect(tankLevel(addRead({ ...rig }, 200, { now: new Date('2026-12-09T09:00:00Z'), day: '2026-12-09' }).vehicle, { cash: [], bores }).level).toBe(200);
    });
    it('learns the use from two Tank now readings when there is only one fill', () => {
        const one = [D('d1', '2026-12-01', 300, 'v_rig')];
        let v = addRead(rig, 380, { now: new Date('2026-12-01T12:00:00Z'), day: '2026-12-01' }).vehicle;
        v = addRead(v, 80, { now: new Date('2026-12-06T09:00:00Z'), day: '2026-12-06' }).vehicle;
        // 380 − 80 = 300 L over 3 bores (2, 3, 5 Dec) = 100 L per bore
        const lv = tankLevel(v, { cash: one, bores, today: '2026-12-15' });
        expect(lv.rate.perBore).toBe(100);
        expect(lv.state).not.toBe('learning');
        expect(lv.level).toBe(0); // 80 − 100 (8 Dec), never below 0
        // a fill between the readings counts as used too: 380 + 300 − 80 = 600 L / 3 bores
        const r = useRate([{ at: '2026-12-04T10:00:00Z', day: '2026-12-04', litres: 300 }], bores, { reads: readsOf(v), today: '2026-12-15' });
        expect(r.perBore).toBe(200);
        // fills first: two fills keep the fill-to-fill answer
        expect(useRate(fillsOf(cash, 'v_rig'), bores, { reads: readsOf(v), today: '2026-12-15' }).perBore).toBe(150);
    });
});

describe('diesel per hour of the compressor (22 Dec 2026)', () => {
    const one = [D('s1', '2026-12-01', 1000, 'v_sup')];
    const b = boresOf([B('2026-12-02', 100, 105), B('2026-12-03', 105, 110)]); // 5 hrs each
    const at = { cash: one, bores: b, today: '2026-12-15' };
    it('one fill: goes down from the first bill at the usual 62 L/hr', () => {
        expect(tankLevel(sup, at).level).toBeNull();
        expect(tankLevel(sup, { ...at, startPerHr: 62 }).level).toBe(1000 - 2 * 5 * 62);
    });
    it('the owner’s own number wins, also over what the fills show', () => {
        expect(tankLevel(sup, { ...at, setPerHr: 50, startPerHr: 62 }).level).toBe(500);
        const two = [...one, D('s2', '2026-12-04', 800, 'v_sup')];
        const learned = tankLevel(sup, { ...at, cash: two, startPerHr: 62 }).rate.perHr;
        expect(learned).not.toBe(62);
        expect(tankLevel(sup, { ...at, cash: two, setPerHr: 50, startPerHr: 62 }).rate.perHr).toBe(50);
    });
    it('a rig lorry tank does not use the compressor number', () => {
        expect(tankLevel(rig, { cash: [D('d1', '2026-12-01', 300, 'v_rig')], bores: b, today: '2026-12-15', setPerHr: 50, startPerHr: 62 }).level).toBeNull();
    });
    it('₹ per litre is the price paid last', () => {
        expect(lastDieselRate([])).toBeNull();
        expect(lastDieselRate([{ type: 'diesel', date: '2026-12-01', litres: 100, amount: 9000 }, { type: 'diesel', date: '2026-12-05', litres: 100, amount: 9100 }, { type: 'diesel', date: '2026-12-09', litres: 100, amount: 9900, deleted: true }])).toBe(91);
    });
});

describe('amount, litres and rate follow each other', () => {
    const go = (x) => dieselFollow({ amount: 3000, typed: true, litres: '', rate: 92.5, ...x });
    it('a typed amount never changes', () => {
        expect(go({})).toEqual({ key: 'lit', value: 32.43 });
        expect(go({ litres: 32, kept: 'lit' })).toEqual({ key: 'rate', value: 93.75 });
        expect(go({ litres: 32, rate: 95, kept: 'rate' })).toEqual({ key: 'lit', value: 31.58 });
        expect(go({ litres: 32, disc: 1.5, kept: 'lit' })).toEqual({ key: 'rate', value: 95.25 });
        expect(go({ rate: '' })).toBe(null);
        expect(go({ rate: '', litres: 30 })).toEqual({ key: 'rate', value: 100 });
    });
    it('no amount typed: litres × rate', () => {
        expect(go({ typed: false, amount: 0, litres: 50 })).toEqual({ key: 'amt', value: 4625 });
        expect(go({ typed: false, amount: 0 })).toBe(null);
    });
    it('the saved amount is the typed one for any numbers', () => {
        let bad = 0;
        for (let a = 50; a < 60000; a += 137) for (const l of [1.5, 7, 32, 61.3, 250, 999]) {
            const { value: rate } = dieselFollow({ amount: a, typed: true, litres: l, rate: '', kept: 'lit' });
            if (rate > 0 && rate <= 500) { const r = makeEntry({ type: 'diesel', litres: l, rate, total: a, paidBy: 'cash' }); if (r.entry?.amount !== a) bad++; }
            const { value: lit } = dieselFollow({ amount: a, typed: true, litres: '', rate: 92.5 });
            if (makeEntry({ type: 'diesel', litres: lit, rate: 92.5, total: a, paidBy: 'later', bunk: 'HP' }).entry?.dueAmount !== a) bad++;
        }
        expect(bad).toBe(0);
    });
    it('changing only the note keeps what was paid; other litres count again; numbers that do not fit are refused', () => {
        const { entry } = makeEntry({ type: 'diesel', litres: 32.43, rate: 92.5, total: 3000, paidBy: 'cash' });
        const again = (x) => makeEntry({ type: 'diesel', litres: 32.43, rate: 92.5, paidBy: 'cash', note: 'x', ...x }, { existing: entry }).entry.amount;
        expect(again({})).toBe(3000);
        expect(again({ litres: 40 })).toBe(3700);
        expect(makeEntry({ type: 'diesel', litres: 10, rate: 92.5, total: 3000 }).error).toMatch(/is not ₹3,000/);
    });
    it('far from last time', () => { expect([rateFar(75, 92.5), rateFar(93.75, 92.5), rateFar(150, 0)]).toEqual([-17.5, 0, 0]); });
});
