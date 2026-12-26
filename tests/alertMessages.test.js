import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { ASK_PIC, MESSAGE_PICS, alertMessage, attendMessage, askLine, askShort, dailyMessage, joinAlerts } from '../supabase/functions/drillrig-push/messages.js';

describe('instant alert messages', () => {
    it('new bill, quotation and payment', () => {
        const b = alertMessage('bill', { billNo: 'TN-42', docType: 'INVOICE', total: 124500, by: 'Kumar', custName: 'Ravi Farms', place: 'Tiruppur', feet: 600, billId: '17' });
        expect([b.title, b.body, b.url]).toEqual(['New bill ₹1,24,500', 'Kumar made TN-42. Ravi Farms, Tiruppur, 600 ft', './?openbill=17']);
        expect(alertMessage('bill', { billNo: 'Q1', docType: 'QUOTATION', total: 5, by: 'K' }).title).toBe('New quotation ₹5');
        const p = alertMessage('paid', { billNo: 'TN-39', amount: 50000, mode: 'UPI', by: 'Priya', due: 12000 });
        expect([p.title, p.body]).toEqual(['Got ₹50,000 by UPI', 'Bill TN-39. Taken by Priya, ₹12,000 left']);
        expect(alertMessage('paid', { billNo: '1', amount: 5, by: 'P', due: 0 }).body).toContain('fully paid');
    });
    it('every question reads as a question', () => {
        const i = { billNo: 'TN-42', cust: 'Ravi', total: 90000 };
        expect(askLine('skip_work', i)).toBe('Skip work details for bill TN-42 (Ravi)?');
        expect(askLine('pay_edit', { ...i, was: 5000, to: 50000, wasMode: 'Cash', toMode: 'UPI' })).toBe('Change a payment on bill TN-42 (Ravi): ₹5,000 → ₹50,000, Cash → UPI?');
        expect(askLine('pay_remove', { ...i, was: 5000, wasMode: 'Cash' })).toBe('Remove the payment ₹5,000 Cash from bill TN-42 (Ravi)?');
        expect(askLine('bill_delete', i)).toBe('Delete bill TN-42 (Ravi), ₹90,000?');
        expect(askLine('discount', { cust: 'Ravi', discount: 2000 })).toBe('Give ₹2,000 discount on a new bill (Ravi)?');
        expect(askLine('bill_change', { ...i, toTotal: 80000 })).toBe('Change bill TN-42 (Ravi) from ₹90,000 to ₹80,000?');
    });
    it('ask and answer', () => {
        const a = { id: 'x', by: 'Kumar', kind: 'skip_work', info: { billNo: 'TN-42', note: 'meter broken' }, status: 'yes', answered_by: 'Mani' };
        expect(alertMessage('ask', {}, a).title).toBe('Kumar needs your OK');
        expect(alertMessage('ask', {}, a).body).toBe('Skip work details for bill TN-42? "meter broken"');
        expect(alertMessage('answer', {}, a)).toMatchObject({ title: 'Mani said yes', body: 'Skip work details for bill TN-42. Open DrillRig to finish.' });
        expect(alertMessage('answer', {}, { ...a, status: 'no' }).title).toBe('Mani did not allow it');
    });
    it('8 PM total and refer steps', () => {
        expect(alertMessage('today', { bores: 1, feet: 1540, got: 20000, spent: 6500 })).toMatchObject({ title: 'Today: 1 bore, 1,540 ft', body: 'Got ₹20,000, spent ₹6,500' });
        expect(alertMessage('today', { bores: 0, feet: 0, got: 500, spent: 0 }).title).toBe('Today: no bore');
        expect(alertMessage('refer', { step: 'joined', name: 'Ravi', need: 3 })).toMatchObject({ title: 'Ravi joined with your code', body: 'When they make 3 bills, you get your gift.', url: './?refer=1' });
        expect(alertMessage('refer', { step: 'joined', name: 'Ravi', need: 6, use_days: 10, rupees: 300 }).body).toBe('When they make 6 bills and use DrillRig for 10 days, you get ₹300 off your plan.');
        expect(alertMessage('refer', { step: 'done', name: 'Ravi', rupees: 600 })).toMatchObject({ title: 'You got ₹600', pic: 'gift' });
        expect(alertMessage('refer', { step: 'done', name: 'Ravi', days: 20, rigs: 2 }).title).toBe('You got 20 free days on each rig');
        expect(alertMessage('refer', { step: 'gift', name: 'Mani', days: 15, rigs: 1 }).title).toBe('You got 15 free days');
        expect(joinAlerts([{ kind: 'today', data: {} }, { kind: 'refer', data: {} }])).toHaveLength(2);
    });
    it('many bills at once become one message; questions never do', () => {
        const bills = Array.from({ length: 5 }, (_, i) => ({ kind: 'bill', data: { total: 1000, by: 'Kumar', billId: String(i) } }));
        const asks = Array.from({ length: 5 }, () => ({ kind: 'ask', data: {} }));
        const out = joinAlerts([...bills, ...asks]);
        expect(out.filter((x) => x.kind === 'ask')).toHaveLength(5);
        expect(out.filter((x) => x.kind === 'bill')[0].many.title).toBe('5 new bills, ₹5,000');
        expect(joinAlerts(bills.slice(0, 3))).toHaveLength(3);
    });
    it('a question in two short lines (Notifications page)', () => {
        const i = { billNo: 'AB-168', cust: 'Murugan', was: 5000, wasMode: 'cash', total: 90000 };
        expect(askShort('pay_remove', i)).toEqual({ ask: 'remove a payment?', about: '₹5,000 cash, bill AB-168, Murugan' });
        expect(askShort('pay_edit', { ...i, to: 50000, toMode: 'UPI' }).about).toBe('₹5,000 → ₹50,000, cash → UPI, bill AB-168, Murugan');
        expect(askShort('bill_delete', i).about).toBe('Bill AB-168, Murugan, ₹90,000');
        expect(askShort('discount', { cust: 'Ravi', discount: 2000 }).about).toBe('₹2,000 on new bill, Ravi');
        expect(askShort('skip_work', i).about).toBe('Bill AB-168, Murugan');
        expect(askShort('bill_change', { ...i, toTotal: 80000 }).about).toBe('₹90,000 → ₹80,000, bill AB-168, Murugan');
        expect(askShort('new_kind').ask).toBe('is it OK?');
    });
    it('every message has its own picture, and the picture is there', () => {
        const a = { id: 'x', by: 'K', status: 'yes', answered_by: 'M', info: {} };
        const all = [...['bill', 'paid', 'joined', 'tester', 'store', 'day', 'today', 'refer', 'ticket_answer'].map((k) => alertMessage(k, {})), alertMessage('notice', { title: 'Hi' }), alertMessage('ticket', {}),
            ...['problem', 'idea', 'question'].map((kind) => alertMessage('ticket', { kind })), ...Object.keys(ASK_PIC).flatMap((kind) => [alertMessage('ask', {}, { ...a, kind }), alertMessage('answer', {}, { ...a, kind })]),
            ...['papers', 'service', 'emi', 'payments', 'stock', 'readings', 'storage'].map((kind) => dailyMessage([{ kind, title: 'x' }], [kind], '2026-12-24')), attendMessage({ ids: ['a'] }, 0)];
        for (const m of all) expect(MESSAGE_PICS, m.title).toContain(m.pic);
        for (const n of MESSAGE_PICS) expect(existsSync(new URL(`../public/msg/${n}.png`, import.meta.url)), n).toBe(true);
        for (const m of all) for (const b of m.acts || []) expect(b.t.length).toBeLessThanOrEqual(20);
    });
});

describe('the once-a-day message', () => {
    const today = '2026-12-24';
    const paper = (till, more = {}) => ({ kind: 'papers', title: 'Insurance, Rig 1', text: 'Till 27 Dec', what: 'Insurance', who: 'Rig 1, TN 45 AB 1234', till, art: 'file-text', ...more });
    it('one paper: the days are counted on the day it goes', () => {
        const m = dailyMessage([paper('2026-12-27')], ['papers'], today);
        expect(m).toMatchObject({ title: 'Insurance', body: 'Ends in 3 days. Rig 1, TN 45 AB 1234. Till 27 Dec', pic: 'file-text', url: './?reminders=1&card=papers' });
        expect(m.acts.map((x) => [x.a, x.t])).toEqual([['open', 'New date'], ['later', 'Tomorrow']]);
        expect(dailyMessage([paper('2026-12-27')], ['papers'], '2026-12-26').body).toMatch(/^Ends tomorrow\. Rig 1/);
        expect(dailyMessage([paper(today)], ['papers'], today).body).toMatch(/^Ends today\. /);
        expect(dailyMessage([paper('2026-12-22')], ['papers'], today).body).toMatch(/^Ended 2 days ago\. /);
        expect(dailyMessage([paper('2026-12-23')], ['papers'], today).body).toMatch(/^Ended 1 day ago\. /);
    });
    it('EMI, and a list from an old app (title and text only)', () => {
        const emi = { kind: 'emi', title: 'Loan EMI, Rig 1', text: '₹42,000 on 28 Dec', what: 'Loan EMI', who: 'Rig 1', till: '2026-12-28' };
        expect(dailyMessage([emi], ['emi'], today)).toMatchObject({ title: 'Loan EMI', body: 'Due in 4 days. Rig 1. ₹42,000 on 28 Dec', pic: 'landmark' });
        expect(dailyMessage([emi], ['emi'], '2026-12-30').body).toMatch(/^2 days late\. Rig 1/);
        expect(dailyMessage([{ kind: 'stock', title: 'Pipes low', text: '12 left' }], ['stock'], today)).toMatchObject({ title: 'Pipes low', body: '12 left', pic: 'cylinder' });
        expect(dailyMessage([{ kind: 'stock', title: 'x', art: '../../evil' }], ['stock'], today).pic).toBe('cylinder');
    });
    it('several = one message; not due, not chosen = nothing; storage always goes', () => {
        const list = [paper('2026-12-27'), { kind: 'stock', title: '7" pipes low' }];
        expect(dailyMessage(list, ['papers', 'stock'], today)).toMatchObject({ title: '2 things to do', body: 'Insurance, Rig 1 · 7" pipes low', pic: 'bell' });
        expect(dailyMessage(list, [], today)).toBeNull();
        expect(dailyMessage([paper('2027-02-01', { on: '2027-01-17' })], ['papers'], today)).toBeNull();
        expect(dailyMessage([{ kind: 'storage', title: 'Phone storage full' }], [], today).title).toBe('Phone storage full');
        expect(dailyMessage(null, null, today)).toBeNull();
    });
});

describe('a customer asked for a bore on the own link (SQL 0073)', () => {
    const d = { name: 'Kumar', village: 'Perundurai', job: 'new', when: 'month', phone: '9876543210' };
    it('who, where, what, when; never the mobile number; opens Bookings', () => {
        const m = alertMessage('request', d);
        expect(m).toMatchObject({ title: 'New request: Kumar, Perundurai', body: 'New bore, this month. From your link.', url: './?reminders=1&card=bookings', pic: 'booking' });
        expect(JSON.stringify(m)).not.toMatch(/98765/);
        expect(alertMessage('request', { ...d, job: 'rebore', when: 'x' }).body).toBe('Re-bore, only asking. From your link.');
    });
    it('three come one by one, more as one', () => {
        const rows = (n) => Array.from({ length: n }, (_, i) => ({ kind: 'request', data: { ...d, name: `P${i}` } }));
        expect(joinAlerts(rows(3))).toHaveLength(3);
        const [one, ...rest] = joinAlerts(rows(5));
        expect(rest).toEqual([]); expect(one.many).toMatchObject({ title: '5 new requests', body: 'P0, P1, P2, P3, P4' });
    });
});

describe('staff spent money (SQL 0074)', () => {
    const d = { id: 'c1', by: 'Kumar', rig: 'Rig 1', amount: 18500, type: 'diesel', litres: 200, how: 'cash', date: '2026-12-26' };
    it('how much, for what, who, which rig; opens Expenses of that day', () => {
        expect(alertMessage('spent', d)).toMatchObject({ title: 'Spent ₹18,500: Diesel', body: 'Kumar, Rig 1. 200 litres, paid by cash', pic: 'fuel', url: './?reminders=1&card=expenses-2026-12-26' });
        expect(alertMessage('spent', { ...d, how: 'later' }).body).toBe('Kumar, Rig 1. 200 litres, pay later');
        expect(alertMessage('spent', { by: 'Kumar', amount: 6200, type: 'expense', cat: 'spares', label: 'Spares', how: 'upi', note: 'Hose pipe' })).toMatchObject({ title: 'Spent ₹6,200: Spares', body: 'Kumar. Paid by UPI. Hose pipe', pic: 'wallet' });
        expect(alertMessage('spent', { ...d, type: 'advance', worker: 'Mani', litres: undefined }).title).toBe('Spent ₹18,500: Advance to Mani');
        expect(alertMessage('spent', { ...d, was: 100 })).toMatchObject({ title: 'Changed to ₹18,500: Diesel', body: 'It was ₹100. Kumar, Rig 1. 200 litres, paid by cash' });
        expect(alertMessage('spent', { date: '"><x' }).url).toBe('./?reminders=1&card=expenses');
    });
    it('many at once become one, and every picture is there', () => {
        const out = joinAlerts(Array.from({ length: 4 }, (_, i) => ({ kind: 'spent', data: { ...d, id: i } })));
        expect(out).toHaveLength(1); expect(out[0].many).toMatchObject({ title: 'Spent ₹74,000, 4 entries', body: 'Kumar', pic: 'wallet' });
        for (const x of [{ type: 'wage' }, { type: 'expense', cat: 'bits_hammers' }, { cat: 'casing_pipes' }, { cat: 'service' }, { cat: 'vehicle_papers' }, {}]) expect(MESSAGE_PICS).toContain(alertMessage('spent', x).pic);
    });
});
