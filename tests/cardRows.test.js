// The rows of the Notifications page (owner, 24 Dec 2026): what each reminder card says, and the Today list.
import { describe, it, expect } from 'vitest';
import * as R from '../src/features/reminders/cardRows.js';
import { activityRow, dayList } from '../src/features/reminders/todayList.js';
import { has3d } from '../src/ui/icons3d.js';

describe('reminder cards as rows', () => {
    const paper = (days, more = {}) => ({ label: 'Insurance', days, till: '2026-12-22', vehicle: 'Rig vehicle', number: 'TN45AB1234', rig: 'Rig 1', ...more });
    it('the chip: late red, soon amber, else plain', () => {
        expect([-2, -1, 0, 1, 7, 12].map((d) => [R.dayChip(d).chip, R.dayChip(d).tone])).toEqual([['2 days late', 'red'], ['1 day late', 'red'], ['Today', 'amber'], ['1 day', 'amber'], ['7 days', 'amber'], ['12 days', '']]);
        expect(R.dayChip(null)).toEqual({});
    });
    it('one paper; with one rig the vehicle is named', () => {
        expect(R.paperRow([paper(-2)])).toMatchObject({ title: 'Insurance, Rig 1', sub: 'Ended 22 Dec, Rig vehicle', chip: '2 days late', what: 'Insurance', who: 'Rig 1, TN45AB1234', till: '2026-12-22' });
        expect(R.paperRow([paper(9, { rig: '', label: 'FC (fitness)', vehicle: 'Rig vehicle · Blue lorry' })])).toMatchObject({ title: 'FC, Rig vehicle Blue lorry', sub: 'Ends 22 Dec, TN45AB1234', chip: '9 days' });
        expect(R.paperRow([paper(-2, { rig: '', vehicle: 'Rig vehicle · Rig vehicle' })]).title).toBe('Insurance, Rig vehicle');
        expect(R.paperRow([paper(1, { number: '', rig: '' })]).sub).toBe('Ends 22 Dec');
    });
    it('10 rigs with many papers: one row, every paper in its list, no days of one of them', () => {
        const all = Array.from({ length: 24 }, (_, i) => paper(i - 3, { rig: `Rig ${i + 1}` }));
        const r = R.paperRow(all);
        expect(r).toMatchObject({ title: '24 papers due', sub: 'Insurance Rig 1, Insurance Rig 2, +22 more', chip: '3 days late', tone: 'red' });
        expect(r.list).toHaveLength(24);
        expect(r.till).toBeUndefined();
        expect(R.paperRow(all.slice(0, 2)).sub).toBe('Insurance Rig 1, Insurance Rig 2');
    });
    it('service, EMI, plan', () => {
        const s = { label: 'Compressor service', left: -40, meter: 'hrs', vehicle: 'Compressor', rig: 'Rig 1', compressor: true };
        expect(R.serviceRow([s])).toMatchObject({ title: 'Compressor service, Rig 1', sub: '40 hrs over, Compressor', chip: 'Late', tone: 'red', art: 'compressor' });
        expect(R.serviceRow([{ ...s, left: 1200, meter: 'km', compressor: false }, s])).toMatchObject({ title: '2 services due', chip: 'Soon', art: 'wrench' });
        expect(R.emiRow({ amount: 42000, date: '2026-12-28', bank: 'SBI', days: 4, rig: 'Rig 1' })).toMatchObject({ title: 'Loan EMI, Rig 1', sub: '₹42,000 on 28 Dec, SBI', chip: '4 days' });
        expect(R.payRow({ rig: 'Rig 2', days: -1, free: true, more: 2 })).toMatchObject({ title: 'DrillRig plan, Rig 2', sub: 'Free time ended, +2 more rigs', tone: 'red' });
    });
    it('stock, tools, diesel, work, readings, storage', () => {
        expect(R.pipeRow({ name: '7"', balance: 120, rig: 'Rig 1' })).toMatchObject({ title: '7" pipes low', sub: '120 ft left on Rig 1', chip: 'Low' });
        expect(R.pipeRow({ name: '5"', balance: -40, negative: true, rig: 'Rig 3', rigs: 4 })).toMatchObject({ title: 'Pipes low on 4 rigs', sub: 'Rig 3: 5" short by 40 ft', chip: 'Short' });
        expect(R.pipeRow({ name: '7"', balance: 1200, also: '10"' }).sub).toBe('1,200 ft left, 10" also low');
        expect(R.bitRow({ name: 'B-1', mm: 158, others: 1 })).toMatchObject({ sub: 'B-1, +1 more', chip: '158 mm' });
        expect(R.hammerRow({ name: '6.5" Atlas · from 1 Dec', used: 10400, life: 10000 }).sub).toBe('6.5" Atlas from 1 Dec, 10,400 of 10,000 ft');
        expect(R.hammerServiceRow({ name: 'Atlas', since: 2000, rig: 'Rig 1' }).title).toBe('Hammer service, Rig 1');
        expect(R.dieselRow({ vehicle: 'Rig lorry', litres: 40.4, fillNow: true })).toMatchObject({ title: 'Diesel low', sub: 'About 40 L in Rig lorry', chip: 'Fill now' });
        expect([R.workRow(1).title, R.workRow(6).title]).toEqual(['1 bill needs work details', '6 bills need work details']);
        expect(R.readingsRow({ rigs: ['Rig 1'], how: 'Weekly', last: '2026-12-01' })).toMatchObject({ title: 'Update readings, Rig 1', sub: 'Weekly km and hours, last 1 Dec' });
        expect(R.storageRow({ level: 'full', title: '⚠ Phone storage full: not saved on this phone', text: 'x' })).toMatchObject({ title: 'Phone storage full: not saved on this phone', tone: 'red' });
        for (const r of [R.workRow(1), R.bitRow({ name: 'a', mm: 1 }), R.pipeRow({ name: '7"', balance: 1 }), R.storageRow({ title: '', text: '' }), R.dieselRow({ vehicle: '', litres: 1 })]) expect(has3d(r.art), r.art).toBe(true);
    });
});

describe('the Today list', () => {
    const now = new Date(2026, 11, 24, 15, 0);
    const e = (action, summary, h = 10, day = 24, more = {}) => ({ action, record_id: 'b1', at: new Date(2026, 11, day, h, 5).toISOString(), actor_name: 'Moorthy', actor_is_me: false, summary: { billNo: 'AB-171', docType: 'INVOICE', custName: 'Murugan', total: 59500, paid: 0, ...summary }, ...more });
    it('bills and payments in plain words', () => {
        expect(activityRow(e('create'), () => 400)).toMatchObject({ title: 'New bill AB-171, ₹59,500', sub: 'Moorthy, Murugan, 400 ft', art: 'receipt', id: 'b1' });
        expect(activityRow(e('create', { docType: 'QUOTATION' }, 1, 1, { actor_is_me: true })).sub).toBe('You, Murugan');
        expect(activityRow(e('update', { paid: 55500, prevPaid: 45500 }))).toMatchObject({ title: 'Payment ₹10,000', sub: 'Bill AB-171, ₹4,000 left, Moorthy', art: 'coins' });
        expect(activityRow(e('update', { paid: 59500, prevPaid: 0 })).sub).toContain('fully paid');
        expect(activityRow(e('update', { paid: 0, prevPaid: 5000 })).title).toBe('Payment ₹5,000 taken off');
        expect(activityRow(e('update', { prevTotal: 60000 }))).toMatchObject({ title: 'Bill AB-171 changed', sub: '₹60,000 → ₹59,500, Moorthy' });
        expect(activityRow(e('delete')).id).toBeNull();
        expect(activityRow(e('update', {}))).toBeNull();
        expect(activityRow({ action: 'create', summary: null, record_id: 'x' }).title).toBe('New bill, ₹0');
    });
    it('today; else yesterday; else nothing', () => {
        const t = dayList([e('create'), e('create', {}, 9, 23)], now);
        expect(t.label).toBe('Today'); expect(t.rows).toHaveLength(1); expect(t.rows[0].time).toMatch(/^10:05\sAM$/);
        expect(dayList([e('update', {}), e('create', {}, 9, 23)], now).label).toBe('Yesterday');
        expect(dayList([e('create', {}, 9, 20)], now)).toBeNull();
        expect(dayList(null, now)).toBeNull();
    });
});
