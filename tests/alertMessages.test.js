import { describe, it, expect } from 'vitest';
import { alertMessage, askLine, joinAlerts } from '../supabase/functions/drillrig-push/messages.js';

describe('instant alert messages', () => {
    it('new bill, quotation and payment', () => {
        const b = alertMessage('bill', { billNo: 'TN-42', docType: 'INVOICE', total: 124500, by: 'Kumar', custName: 'Ravi Farms', place: 'Tiruppur', feet: 600, billId: '17' });
        expect([b.title, b.body, b.url]).toEqual(['New bill · TN-42 · ₹1,24,500', 'Kumar · Ravi Farms, Tiruppur · 600 ft', './?openbill=17']);
        expect(alertMessage('bill', { billNo: 'Q1', docType: 'QUOTATION', total: 5, by: 'K' }).title).toBe('New quotation · Q1 · ₹5');
        const p = alertMessage('paid', { billNo: 'TN-39', amount: 50000, mode: 'UPI', by: 'Priya', due: 12000 });
        expect([p.title, p.body]).toEqual(['Payment ₹50,000 · UPI', 'Bill TN-39 · taken by Priya · ₹12,000 left']);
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
    it('many bills at once become one message; questions never do', () => {
        const bills = Array.from({ length: 5 }, (_, i) => ({ kind: 'bill', data: { total: 1000, by: 'Kumar', billId: String(i) } }));
        const asks = Array.from({ length: 5 }, () => ({ kind: 'ask', data: {} }));
        const out = joinAlerts([...bills, ...asks]);
        expect(out.filter((x) => x.kind === 'ask')).toHaveLength(5);
        expect(out.filter((x) => x.kind === 'bill')[0].many.title).toBe('5 new bills · ₹5,000');
        expect(joinAlerts(bills.slice(0, 3))).toHaveLength(3);
    });
});
