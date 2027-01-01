// Bookings (25 Dec 2026): what is saved, where it stands, whose it is, and money that is counted once only.
import { describe, it, expect } from 'vitest';
import {
    addDays, advanceOf, bookingsOf, cancelled, clockHours, comingGroups, dayHead, dayText, isBilled, isKept, isOpen, isRunning, lineOf, makeBooking, monthGrid, moveMonth,
    nameOf, nextBores, onDay, onThatDay, openMoney, payText, reopened, startWords, stepOf, weekOf, withAdvance, withoutAdvance
} from '../src/features/bookings/bookingMath.js';
import { waitingCustomer } from '../src/features/onboarding/finishBill.js';
import { paymentModes, trend } from '../src/features/report/reportMath.js';
import { mergeBillPayments } from '../src/cloud/syncPlan.js';

const T = '2026-12-25';
const now = new Date('2026-12-25T06:00:00Z');
const make = (o = {}) => makeBooking({ name: 'Gopal', village: 'Tiruppur', phone: '+919843012345', date: T, ...o }, { now }).booking;
const pay = (b, amount, o = {}) => withAdvance(b, { amount, way: 'cash', ...o }, { today: T, now: new Date(now.getTime() + amount) }).booking;

describe('one booking', () => {
    it('only a name is a must; an agent without a name is enough', () => {
        expect(makeBooking({ name: '  ' }).error).toMatch(/name/);
        const b = makeBooking({ agent: { id: 'a1', name: 'Muthu', phone: '1' } }).booking;
        expect(nameOf(b)).toBe("Muthu's customer");
        expect(b.date).toBe('');
        expect(makeBooking({ name: 'A', date: '2026-13-45' }).error).toBeTruthy();
    });
    it('changing the details keeps the money, the id and who booked it', () => {
        const b = pay(make(), 5000);
        const c = makeBooking({ name: 'Gopalan', date: '' }, { existing: b, now }).booking;
        expect([c.id, advanceOf(c), c.name, c.date, c.createdAt]).toEqual([b.id, 5000, 'Gopalan', '', b.createdAt]);
        expect(c.rigId).toBeUndefined();
    });
    it('odd input is cleaned', () => {
        const b = make({ feet: '99999', dia: '7"', job: 'x', name: 'A'.repeat(200) });
        expect([b.feet, b.dia, b.job, b.name.length]).toEqual([5000, '6.5"', 'new', 80]);
        expect(lineOf(b, 'Rig 1')).toBe('Rig 1, new bore, 5,000 ft');
    });
});
describe('advance', () => {
    it('several, each on its own day, in order of the day', () => {
        let b = pay(make(), 5000, { date: '2026-12-22' });
        b = pay(b, 10000, { date: '2026-12-19', way: 'upi' });
        expect(b.payments.map((p) => p.date)).toEqual(['2026-12-19', '2026-12-22']);
        expect(advanceOf(b)).toBe(15000);
        expect(payText(b.payments[0])).toBe('19 Dec, UPI');
        expect(b.payments.every((p) => p.isAdvance)).toBe(true);
    });
    it('none, or a day that is still to come: refused', () => {
        expect(withAdvance(make(), { amount: '0' }, { today: T }).error).toBeTruthy();
        expect(withAdvance(make(), { amount: '100', date: '2026-12-26' }, { today: T }).error).toMatch(/later/);
    });
    it('changed and removed; a removed one does not come back from another phone', () => {
        const b = pay(make(), 5000);
        const id = b.payments[0].id;
        expect(advanceOf(withAdvance(b, { amount: 7000, way: 'bank' }, { payId: id, today: T, now }).booking)).toBe(7000);
        const less = withoutAdvance(b, id, now);
        expect(advanceOf(less)).toBe(0);
        const merged = mergeBillPayments(less, b);
        expect(advanceOf(merged || less)).toBe(0);
    });
    it('two phones add one each: both stay', () => {
        const b = make();
        const merged = mergeBillPayments(pay(b, 5000), pay(b, 3000));
        expect(advanceOf(merged)).toBe(8000);
    });
});
describe('where it stands', () => {
    it('booked, drilling, bill made; a deleted bill opens it again', () => {
        const b = make();
        expect(stepOf(b)).toBe(1);
        expect(stepOf({ ...b, startedAt: 'x' })).toBe(2);
        const done = { ...b, billId: 'h1' };
        expect([stepOf(done), isOpen(done), isBilled(done, () => false), isOpen(done, () => false)]).toEqual([3, false, false, true]);
    });
    it('cancelled: given back goes out today, kept waits for the next bore', () => {
        const b = pay(make(), 5000, { date: '2026-12-20' });
        const back = cancelled(b, { money: 'back', way: 'cash', today: T, now });
        expect(advanceOf(back)).toBe(0);
        expect(back.payments[1]).toMatchObject({ amount: -5000, date: T, refund: true });
        expect(isKept(back)).toBe(false);
        const keep = cancelled(b, { money: 'keep', today: T, now });
        expect([isKept(keep), isOpen(keep), isOpen(reopened(keep, now))]).toEqual([true, false, true]);
        expect(cancelled(make(), { money: 'keep', today: T, now }).cancel.money).toBe('');
    });
});
describe('lists', () => {
    const list = [make({ date: '2026-12-29', name: 'C' }), make({ date: '', name: 'D' }), make({ date: '2026-12-24', name: 'A' }), make({ date: '2026-12-26', name: 'B' })];
    it('late first, then the days, no date last', () => {
        expect(comingGroups(list, T).map((g) => [g.day, g.late, g.list.length])).toEqual([['2026-12-24', true, 1], ['2026-12-26', false, 1], ['2026-12-29', false, 1], ['', false, 1]]);
        const n = nextBores(list, T);
        expect([n.groups.length, n.total]).toEqual([2, 4]);
    });
    it('3,000 bookings are quick and Home shows five', () => {
        const many = Array.from({ length: 3000 }, (_, i) => ({ ...make({ date: addDays(T, i % 40) }), id: `b${i}` }));
        const t = performance.now();
        const n = nextBores(many, T);
        expect(n.groups.flatMap((g) => g.list)).toHaveLength(5);
        expect(n.total).toBe(3000);
        expect(performance.now() - t).toBeLessThan(400);
    });
    it('another bore of the same rig that day', () => {
        const a = { ...make(), id: 'a', rigId: 'r1' };
        expect(onThatDay([a], T, 'r1')).toHaveLength(1);
        expect(onThatDay([a], T, 'r1', undefined, 'a')).toHaveLength(0);
        expect(onThatDay([a], T, 'r2')).toHaveLength(0);
        expect(onDay([a, { ...a, status: 'cancelled' }], T)).toHaveLength(1);
    });
    it('damaged rows never stop a page', () => {
        const bad = [null, {}, { id: 'x', payments: 'y' }, { id: 'z', date: 5, payments: [null, 3] }];
        expect(() => { comingGroups(bad, T); nextBores(bad, T); openMoney(bad); bookingsOf(bad, { name: 'a' }); onDay(bad, T); }).not.toThrow();
    });
});
describe('whose booking', () => {
    const b = make();
    it('by mobile, customer or name; another mobile is another person', () => {
        expect(bookingsOf([b], { phone: '98430 12345' })).toHaveLength(1);
        expect(bookingsOf([b], { phone: '9999999999', name: 'Gopal' })).toHaveLength(0);
        expect(bookingsOf([b], { name: 'gopal ', village: 'tiruppur' })).toHaveLength(1);
        expect(bookingsOf([b], { name: 'Gopal', village: 'Salem' })).toHaveLength(0);
        expect(bookingsOf([b], {})).toHaveLength(0);
        expect(bookingsOf([{ ...b, billId: 'h1' }], { phone: '9843012345' })).toHaveLength(0);
    });
    it('"Finish the bill" does not ask for a customer whose bore is still to come', () => {
        const customers = [{ id: 'c1', name: 'Gopal', phone: '9843012345', village: 'Tiruppur' }];
        expect(waitingCustomer({ customers }).name).toBe('Gopal');
        expect(waitingCustomer({ customers, booked: [b] })).toBeNull();
    });
});
describe('money before the bill', () => {
    it('counted until the bill is made, then only in the bill', () => {
        const b = pay(make(), 5000);
        expect(openMoney([b])[0]).toMatchObject({ advanceOnly: true, bookingId: b.id, snapshot: { grandTotal: 0 } });
        expect(openMoney([{ ...b, billId: 'h1' }])).toHaveLength(0);
        expect(openMoney([{ ...b, billId: 'h1' }], () => false)).toHaveLength(1);
        expect(openMoney([{ ...b, keptTo: 'b2' }])).toHaveLength(0);
        expect(openMoney([make()])).toHaveLength(0);
    });
});
describe('days', () => {
    it('words, weeks and months', () => {
        expect(dayText('2027-01-21', T)).toBe('Thu 21 Jan 2027');
        expect(dayHead(T, T)).toBe('Today, Fri 25 Dec');
        expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
        expect(weekOf('2026-12-27')[0]).toBe('2026-12-21');
        expect(moveMonth('2026-12', 1)).toBe('2027-01');
        expect(monthGrid('2027-02').flat().filter(Boolean)).toHaveLength(28);
        expect(monthGrid('2026-12')[0]).toEqual([null, null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']);
    });
});
describe('Full report', () => {
    it('received has the advances of bookings, never a bore or a billed rupee', () => {
        const r = { start: '2026-12-01', end: '2026-12-31' };
        const kept = pay(make(), 5000);
        const back = cancelled(pay(make(), 3000, { date: '2026-12-20' }), { money: 'back', way: 'cash', today: T, now });
        const rows = openMoney([kept, back]);
        const t = trend(rows, r).buckets;
        const sum = (k) => t.reduce((n, b) => n + b[k], 0);
        expect([sum('billed'), sum('bores'), sum('feet')]).toEqual([0, 0, 0]);
        expect(t.every((b) => b.received >= 0)).toBe(true);
        expect(paymentModes(rows, r)).toEqual([{ mode: 'Advance', amount: 5000 }]);
    });
});

describe('Start on Home (1 Jan 2027)', () => {
    const at = (d, h, m = 0) => new Date(2027, 0, d, h, m).toISOString();
    it('since when it drills, in words', () => {
        expect(startWords({}, '2027-01-05')).toBe('');
        expect(startWords({ startedAt: at(5, 9, 40) }, '2027-01-05')).toBe('Started 9:40 AM');
        expect(startWords({ startedAt: at(4, 0, 5) }, '2027-01-05')).toBe('Started 4 Jan, 12:05 AM');
        expect(startWords({ startedAt: at(4, 13), doneAt: at(4, 20) }, '2027-01-05')).toBe('Finished, no bill yet');
        expect(startWords({ startedAt: 'x' }, '2027-01-05')).toBe('Started');
    });
    it('running until it is finished', () => {
        expect([isRunning({}), isRunning({ startedAt: 'x' }), isRunning({ startedAt: 'x', doneAt: 'y' }), isRunning(null)]).toEqual([false, true, false, false]);
    });
    it('hours by the clock; nothing when the bill came days later or before', () => {
        expect(clockHours({ startedAt: at(5, 9) }, { createdAt: at(5, 15, 30) })).toBe(6.5);
        expect(clockHours({ startedAt: at(5, 9), doneAt: at(5, 13) }, { createdAt: at(6, 15) })).toBe(4);
        expect(clockHours({ startedAt: at(5, 9) }, { createdAt: at(9, 9) })).toBeNull();
        expect(clockHours({ startedAt: at(5, 9) }, { createdAt: at(5, 8) })).toBeNull();
        expect(clockHours(null, { createdAt: at(5, 8) })).toBeNull();
    });
});
