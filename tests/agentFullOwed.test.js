import { describe, it, expect } from 'vitest';
import { bookingForBill, agentLedger, lastBooking } from '../src/features/agents/agentMath.js';

const snap = { docType: 'INVOICE', grandTotal: 100000, totalDepth: 500, drillingDepth: 500 };
const bill = (id, agent, date, extra = {}) => ({ id, billNo: id, billDate: date, snapshot: snap, payments: [], agent, ...extra });

describe('agent pays full bill, commission given separately (v2.47)', () => {
    it('owed full bill keeps the commission; older full bill stays 0', () => {
        const rule = { type: 'fixed', fixed: 3000 };
        const owed = bookingForBill({ agentId: 'a', agentName: 'S', mode: 'agentFull', owed: true, rule }, snap);
        expect(owed.commission).toBe(3000);
        expect(owed.owed).toBe(true);
        const old = bookingForBill({ agentId: 'a', agentName: 'S', mode: 'agentFull', rule }, snap);
        expect(old.commission).toBe(0);
        expect(old.owed).toBeUndefined();
    });
    it('ledger: he owes the full bill, we owe his commission', () => {
        const agent = { id: 'a', payments: [] };
        const l = agentLedger(agent, [bill('1', { id: 'a', mode: 'agentFull', owed: true, commission: 3000 }, '2026-12-08')]);
        expect(l.heOwes).toBe(100000);
        expect(l.earned).toBe(3000);
        expect(l.net).toBe(97000);
    });
    it('lastBooking gives the newest bill choice and rule', () => {
        const bills = [
            bill('1', { id: 'a', mode: 'agentNet', rule: { type: 'fixed', fixed: 2000 } }, '2026-12-01'),
            bill('2', { id: 'a', mode: 'agentFull', owed: true, rule: { type: 'perft', drill: 5, extra: 500 } }, '2026-12-07'),
            bill('3', { id: 'b', mode: 'customer', rule: { type: 'none' } }, '2026-12-09')
        ];
        const last = lastBooking('a', bills);
        expect(last.mode).toBe('agentFull');
        expect(last.owed).toBe(true);
        expect(last.rule.drill).toBe(5);
        expect(last.rule.extra).toBe(500);
        expect(lastBooking('z', bills)).toBeNull();
    });
});
