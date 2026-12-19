// Bit & hammer life (owner 19 Dec 2026): godown / dealer / office, dealer answer (repaired, refund,
// not accepted), bit history with the size change per point, refunds in Money, paused days.
import { describe, it, expect } from 'vitest';
import { parkTool, sendToDealer, dealerAnswer, openDealer, reuseTool, refundsIn, finishTool } from '../src/features/tools/toolsMath.js';
import { bitHistory, toolPoints } from '../src/features/work/workMath.js';
import { toolFeet } from '../src/features/tools/toolLife.js';
import { moneyFor } from '../src/features/money/moneyMath.js';

const now = new Date('2026-12-19T10:00:00');
const bit = { id: 'k1', tool: 'bit', size: '6.5', code: 'KB-1', newMm: 165, price: 9500, purchasedOn: '2026-11-02', status: 'active', rigId: 'r1', from: 'Sri Murugan' };
const bill = (id, day, ft, mm, toolId = 'k1') => ({ id, billNo: id, billDate: day, createdAt: `${day}T08:00:00Z`, snapshot: { docType: 'INVOICE', totalDepth: ft }, work: { bits: [{ toolId, mm }] } });

describe('bit life: godown, dealer, refund', () => {
    it('godown / office park it; Back to use closes the pause', () => {
        const g = parkTool(bit, 'godown', { date: '2026-12-01' }, now);
        expect([g.status, g.pausedOn]).toEqual(['godown', '2026-12-01']);
        expect(parkTool(bit, 'sold').status).toBe('active'); // only godown / office
        const back = reuseTool(g, now);
        expect(back.status).toBe('active');
        expect(back.pausedOn).toBeUndefined();
        expect(back.pauses).toEqual([{ from: '2026-12-01', to: '2026-12-19' }]);
    });

    it('send to dealer needs the problem; then Pending', () => {
        expect(sendToDealer(bit, {}, now).error).toMatch(/problem/);
        const r = sendToDealer(bit, { date: '2026-12-10', problem: 'Button crack', mm: 163.5 }, now);
        expect(r.tool.status).toBe('dealer');
        expect(openDealer(r.tool)).toMatchObject({ sentOn: '2026-12-10', problem: 'Button crack', to: 'Sri Murugan', mm: 163.5 });
    });

    it('repaired: same bit back in use; refund: ends, amount kept, price unchanged; not accepted: back', () => {
        const sent = sendToDealer(bit, { date: '2026-12-10', problem: 'Crack' }, now).tool;
        expect(dealerAnswer(sent, { kind: 'refund', date: '2026-12-12' }, now).error).toMatch(/refund amount/);
        expect(dealerAnswer(sent, { kind: 'repaired', date: '2026-12-01' }, now).error).toMatch(/before it was sent/);
        const rep = dealerAnswer(sent, { kind: 'repaired', date: '2026-12-12', amount: '0' }, now).tool;
        expect([rep.status, openDealer(rep), rep.dealerLog[0].result]).toEqual(['active', null, 'repaired']);
        expect(rep.pauses).toEqual([{ from: '2026-12-10', to: '2026-12-19' }]);
        const ref = dealerAnswer(sent, { kind: 'refund', date: '2026-12-14', amount: '3,200' }, now).tool;
        expect([ref.status, ref.finishedOn, ref.price, ref.dealerLog[0].amount]).toEqual(['finished', '2026-12-14', 9500, 3200]);
        expect(refundsIn([ref], '2026-12').map((x) => x.rec.amount)).toEqual([3200]);
        expect(refundsIn([ref], '2026-11')).toEqual([]);
        expect(dealerAnswer(sent, { kind: 'rejected', date: '2026-12-14' }, now).tool.status).toBe('active');
        expect(dealerAnswer(bit, { kind: 'repaired' }, now).error).toMatch(/not at the dealer/);
    });

    it('Money: a refund adds to profit for its month (and rig)', () => {
        const ref = dealerAnswer(sendToDealer(bit, { date: '2026-12-10', problem: 'Crack' }, now).tool, { kind: 'refund', date: '2026-12-14', amount: 3200 }, now).tool;
        const x = moneyFor({ bills: [], cash: [], tools: [ref], month: '2026-12' });
        expect([x.refunds, x.profit]).toEqual([3200, 3200]);
        expect(moneyFor({ bills: [], cash: [], tools: [ref], month: '2026-12', rig: 'r2' }).refunds).toBe(0);
        expect(moneyFor({ bills: [], cash: [], month: '2026-12' }).refunds).toBe(0); // old callers
    });
});

describe('bit history: size per point and the change, no "sharpen"', () => {
    it('bought → points with change → dealer visit', () => {
        const bills = [bill('212', '2026-11-05', 420, 165), bill('214', '2026-11-08', 380, 165), bill('217', '2026-11-12', 210, 164.5), bill('219', '2026-11-20', 570, 163.5)];
        const pts = toolPoints(bills).k1;
        expect(pts.map((p) => [p.billNo, p.ft, p.mm])).toEqual([['212', 420, 165], ['214', 380, 165], ['217', 210, 164.5], ['219', 570, 163.5]]);
        const t = sendToDealer(bit, { date: '2026-12-01', problem: 'Crack', mm: 163.5 }, now).tool;
        const ev = bitHistory(t, pts);
        expect(ev.map((e) => e.kind)).toEqual(['bought', 'point', 'point', 'point', 'point', 'sent']);
        expect(ev.filter((e) => e.kind === 'point').map((e) => [e.n, e.change])).toEqual([[1, 0], [2, 0], [3, -0.5], [4, -1]]);
    });
    it('an old "sharpened" record shows as a size line', () => {
        const ev = bitHistory({ ...bit, sharpens: [{ date: '2026-11-10', mmAfter: 164 }] }, [{ day: '2026-11-12', billNo: '9', ft: 100, mm: 164 }]);
        expect(ev.map((e) => e.kind)).toEqual(['bought', 'size', 'point']);
        expect(ev[2].change).toBe(0);
    });
});

describe('feet stop while in the godown / at the dealer', () => {
    it('no feet from bills on paused days', () => {
        const bills = [bill('a', '2026-11-05', 400, 165), bill('b', '2026-12-05', 300, 165), bill('c', '2026-12-25', 200, 165)];
        const t = { ...bit, pauses: [{ from: '2026-12-01', to: '2026-12-20' }] };
        expect(toolFeet([t], bills).k1.feet).toBe(600);
        const parked = parkTool(bit, 'godown', { date: '2026-12-01' }, now);
        expect(toolFeet([parked], bills).k1.feet).toBe(400);
        const ended = finishTool(parked, { date: '2026-12-30' }, now);
        expect(toolFeet([ended], bills).k1.feet).toBe(400); // ended later: still counts only till it went to the godown
    });
});
