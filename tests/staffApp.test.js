// Staff's own page "My work" and the Aadhaar number (owner, 25 Dec 2026). The server's side: tests/sqlStaffApp.test.js.
import { describe, it, expect } from 'vitest';
import { aadhaarProblem, goodAadhaar, lastFour, masked, spaced, withoutId } from '../src/features/workers/aadhaar.js';
import { cleanCode, firstMonth, keepPage, monthOf, sayDays } from '../src/features/mywork/myWorkMath.js';
import { ledger } from '../src/features/workers/attendanceMath.js';
import { makeWorker, inputOf } from '../src/features/workers/workersMath.js';
import { alertMessage, joinAlerts } from '../supabase/functions/drillrig-push/messages.js';

describe('Aadhaar number', () => {
    it('one wrong digit or two swapped ones are found', () => {
        expect(goodAadhaar('2345 6789 0124')).toBe(true);
        for (const bad of ['2345 6789 0125', '3245 6789 0124', '1234 5678 9012', '0000 0000 0000', '234567890']) expect(goodAadhaar(bad)).toBe(false);
        expect(aadhaarProblem('')).toBe('');
        expect(aadhaarProblem('1234')).toMatch(/12 digits/);
        expect(aadhaarProblem('2345 6789 0125')).toMatch(/not right/);
    });
    it('a phone shows and backs up only the last 4', () => {
        expect(spaced('234567890124')).toBe('2345 6789 0124');
        expect(masked({ aadhaarLast4: '0124' })).toBe('XXXX XXXX 0124');
        expect(masked({})).toBe('');
        expect(lastFour({ aadhaar: '2345 6789 0124' })).toBe('0124');
        expect(withoutId({ name: 'A', aadhaar: '2345 6789 0124' })).toEqual({ name: 'A', aadhaarLast4: '0124' });
    });
    it('is not typed into a field of their own either', () => {
        expect(makeWorker({ name: 'A', own: [{ label: 'Aadhaar', value: '2345 6789 0124' }] }).error).toBeTruthy();
    });
});

const d = { worker: { id: 'w1', name: 'Ramu', joinedOn: '2026-11-28', wages: [{ from: '2026-11-28', perDay: 800 }], opening: { amount: 1000, date: '2026-11-28' } },
    marks: [['2026-11-28', 'present'], ['2026-11-30', 'half'], ['2026-12-01', 'present'], ['2026-12-02', 'absent'], ['2026-12-03', 'present']],
    cash: [{ type: 'advance', amount: 500, date: '2026-12-02', paidBy: 'cash' }, { type: 'wage', amount: 300, date: '2026-12-03', paidBy: 'upi' }], said: [['2026-12-24', 'half', 'new']] };

describe('My work', () => {
    it('a month: salary, given, and the balance with what was open before', () => {
        const m = monthOf(d, '2026-12', '2026-12-25');
        expect(m).toMatchObject({ days: 2, salary: 1600, given: 800, before: 200, balance: 1000 });
        expect(m.money.map((x) => [x.type, x.amount, x.paidBy])).toEqual([['wage', 300, 'upi'], ['advance', 500, 'cash']]);
        expect(monthOf(d, '2026-11', '2026-12-25')).toMatchObject({ days: 1.5, salary: 1200, given: 1000, before: 0, balance: 200 });
        expect(firstMonth(d, '2026-12-25')).toBe('2026-11');
    });
    it('the same balance as on the owner\'s phone', () => {
        const own = ledger(d.worker, d.marks.map(([date, status]) => ({ workerId: 'w1', date, status })), d.cash.map((c) => ({ ...c, workerId: 'w1' })), { until: '2026-12-25' });
        expect(monthOf(d, '2026-12', '2026-12-25').balance).toBe(own.balance);
    });
    it('only days shown (no money): nothing breaks', () => {
        expect(monthOf({ ...d, cash: [], worker: { id: 'w1', name: 'Ramu' } }, '2026-12', '2026-12-25')).toMatchObject({ days: 2, salary: 0, balance: 0 });
        expect(firstMonth({ worker: {}, marks: [], cash: [] }, '2026-12-25')).toBe('2026-12');
    });
    it('what can be said about today and yesterday', () => {
        expect(sayDays(d, '2026-12-25').map((x) => [x.day, x.state])).toEqual([['2026-12-25', 'ask'], ['2026-12-24', 'new']]);
        expect(sayDays({ ...d, said: [['2026-12-25', 'present', 'no']] }, '2026-12-25')[0].state).toBe('no');
        expect(sayDays(d, '2026-12-03')[0]).toMatchObject({ state: 'marked', status: 'present' });
        expect(sayDays({ worker: { joinedOn: '2026-12-25' } }, '2026-12-25')).toHaveLength(1); // not before they joined
    });
    it('links and pages on a phone', () => {
        expect(cleanCode(' ramu-2345 67')).toBe('RAMU234567');
        const a = { key: '1', who: 'own', name: 'Ramu', company: 'X' };
        expect(keepPage([a], { ...a, key: '2' }).map((p) => p.key)).toEqual(['2']); // a new link for the same person
        expect(keepPage([a], { key: '3', who: 'family', name: 'Ramu', company: 'X' })).toHaveLength(2);
    });
    it('checked details go into the staff record, the pay stays', () => {
        const w = makeWorker({ name: 'Ramu', type: 'labour', phone: '9000000001', perDay: 800, joinedOn: '2026-11-28', opening: '1000' }).worker;
        const next = makeWorker({ ...inputOf(w), name: 'Ramu Kumar', address: 'Bihar', emergency: 'Sita, wife', emergencyPhone: '9000000002' }, { existing: w, workers: [w] }).worker;
        expect(next).toMatchObject({ id: w.id, code: w.code, name: 'Ramu Kumar', address: 'Bihar', emergencyPhone: '9000000002', wages: w.wages, opening: w.opening, joinedOn: w.joinedOn });
    });
});

describe('the owner\'s phone message', () => {
    it('details and "something is wrong"; never joined, never a number', () => {
        expect(alertMessage('staff', { by: 'Ramu', what: 'details' })).toMatchObject({ title: 'Ramu sent the details', body: 'Check once, then it is saved.', url: './?reminders=1', pic: 'file-text' });
        expect(alertMessage('staff', { by: 'Ramu', what: 'wrong', text: 'I came on the 12th' })).toMatchObject({ title: 'Ramu: something is wrong', body: 'I came on the 12th', pic: 'headphones' });
        expect(joinAlerts(Array.from({ length: 5 }, () => ({ kind: 'staff', data: { by: 'A', what: 'wrong' } })))).toHaveLength(5);
    });
});
