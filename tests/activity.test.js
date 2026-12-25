import { describe, it, expect } from 'vitest';
import { describeActivity, activityTime } from '../src/cloud/activity.js';

const e = (action, summary, extra = {}) => ({ kind: 'bill', record_id: 'b1', action, actor_name: 'Murugan', actor_is_me: false, summary, ...extra });

describe('activity log wording', () => {
    it('bill lifecycle', () => {
        expect(describeActivity(e('create', { billNo: 'SM-121', total: 50000 }))).toBe('Murugan created bill #SM-121 (₹50,000)');
        expect(describeActivity(e('update', { billNo: 'SM-121', total: 52000, prevTotal: 50000 })))
            .toBe('Murugan edited bill #SM-121: total ₹50,000 → ₹52,000');
        expect(describeActivity(e('update', { billNo: 'SM-121', paid: 10000, prevPaid: 0 })))
            .toBe('Murugan recorded a payment on bill #SM-121: paid ₹0 → ₹10,000');
        expect(describeActivity(e('update', { billNo: 'SM-121', paid: 0, prevPaid: 10000 })))
            .toBe('Murugan changed payments on bill #SM-121: paid ₹10,000 → ₹0');
        expect(describeActivity(e('update', { billNo: 'SM-121' }))).toBe('Murugan edited bill #SM-121');
        expect(describeActivity(e('delete', { billNo: 'SM-121' }, { actor_is_me: true }))).toBe('You deleted bill #SM-121');
        expect(describeActivity(e('restore', { billNo: 'SM-Q5', docType: 'QUOTATION' }))).toBe('Murugan restored quotation #SM-Q5');
    });

    it('customers and settings', () => {
        expect(describeActivity({ kind: 'customer', action: 'create', actor_name: 'Kumar', summary: { name: 'Ravi' } })).toBe('Kumar added customer Ravi');
        expect(describeActivity({ kind: 'setting', action: 'update', actor_name: 'Mani', summary: { setting: 'rates' } })).toBe('Mani changed the rates');
    });

    it('never throws on missing data', () => {
        expect(describeActivity({})).toContain('Someone');
        expect(describeActivity(null)).toContain('Someone');
        expect(activityTime('not a date')).toBe('');
    });
});

describe('things that are not a bill (25 Dec 2026: staff and expenses were written as "bill #w1")', () => {
    const e = (kind, action, summary) => describeActivity({ kind, action, summary, actor_name: 'Murugan', record_id: 'x1' });
    it('each kind in its own words, never a bill or an id', () => {
        expect(e('booking', 'create', { name: 'Gopal', place: 'Tiruppur' })).toBe('Murugan booked Gopal, Tiruppur');
        expect(e('booking', 'update', { name: 'Gopal', status: 'cancelled' })).toBe('Murugan cancelled the booking of Gopal');
        expect(e('booking', 'update', { name: 'Gopal', status: 'open' })).toBe('Murugan changed the booking of Gopal');
        expect(e('worker', 'create', { name: 'Ravi' })).toBe('Murugan added staff Ravi');
        expect(e('attendance', 'update', { worker: 'Ravi', date: '2026-12-25' })).toBe('Murugan changed the attendance of Ravi on 25/12/2026');
        expect(e('tool', 'delete', { tool: 'bit', brand: 'Mission', code: 'M-1' })).toBe('Murugan deleted bit Mission M-1');
        expect(e('cash', 'create', { type: 'diesel', amount: 5000 })).toBe('Murugan added diesel of ₹5,000');
        for (const k of ['stock', 'agent', 'dealer', 'vehicle', 'asset', 'cash', 'tool', 'worker', 'attendance', 'later']) expect(e(k, 'update', {}), k).not.toMatch(/bill|x1|undefined/);
    });
});
