// What the full check of 28 Dec 2026 found in the app itself (SQL part: sqlFullCheck.test.js, screens: e2e/fullcheck.e2e.mjs).
import { describe, it, expect } from 'vitest';
import { hashData, mergeTwoCopies, planPull, planPush, recordKey } from '../src/cloud/syncPlan.js';
import { computeBillTotals } from '../src/core/slabEngine.js';
import { firstSmallCard, SMALL_DIA } from '../src/core/boreSize.js';
import { toolFeet } from '../src/features/tools/toolLife.js';
import { collectReport, paymentsReport } from '../src/features/reports/reportRows.js';
import { dueOf, paymentModes } from '../src/features/report/reportMath.js';
import { gotIn, moneyFor } from '../src/features/money/moneyMath.js';
import { holderFacts } from '../src/features/home/homePay.js';

const pay = (id, amount, more = {}) => ({ id, amount, date: '2026-12-28', mode: 'Cash', ...more });
const base = { id: 'b1', billNo: 'SM-1', custName: 'Raja', createdAt: '2026-12-20T05:00:00.000Z', payments: [pay('p0', 1000)], snapshot: { docType: 'INVOICE', grandTotal: 50000, totalDepth: 500 } };
const indexOf = (kind, d) => new Map([[recordKey(kind, d.id), { kind, id: d.id, data: d, hash: hashData(d) }]]);
const pull = (mine, theirs, kind = 'bill') => planPull([{ kind, id: mine.id, data: theirs, deleted: false }], indexOf(kind, mine), { [recordKey(kind, mine.id)]: hashData(base) });

describe('one bill changed on two phones', () => {
    const changed = { ...base, custName: 'Raja Mohan', updatedAt: '2026-12-28T06:00:00.000Z', snapshot: { ...base.snapshot, grandTotal: 62000, totalDepth: 620 } };
    const paid = { ...base, payments: [...base.payments, pay('p1', 5000)] };

    it('a payment taken without internet does not put the old bill back; both stay', () => {
        const plan = pull(paid, changed);
        expect(plan.apply).toHaveLength(1);
        const d = plan.apply[0].data;
        expect([d.custName, d.snapshot.grandTotal, d.payments.map((p) => p.id)]).toEqual(['Raja Mohan', 62000, ['p0', 'p1']]);
        expect(plan.apply[0].merged).toBe(true);
        expect(plan.synced).toEqual({}); // so it is uploaded next
        expect(planPush(indexOf('bill', d), { 'bill:b1': hashData(base) })).toHaveLength(1);
    });
    it('the other way round: my change stays and their payment comes in', () => {
        const d = pull(changed, paid).apply[0].data;
        expect([d.custName, d.payments.map((p) => p.id)]).toEqual(['Raja Mohan', ['p0', 'p1']]);
    });
    it('both changed the details: the later one is kept on both phones, and the user is told', () => {
        const later = { ...base, custName: 'Raja K', updatedAt: '2026-12-28T07:00:00.000Z' };
        const a = pull(changed, later);
        expect(a.apply[0]).toMatchObject({ data: later });
        expect(a.apply[0].merged).toBeUndefined();
        expect(a.newer).toEqual(['bill:b1']);
        expect(a.synced['bill:b1']).toBe(hashData(later));
        const b = pull(later, changed);
        expect(b.apply).toEqual([]);
        expect([b.newer, b.conflicts]).toEqual([[], ['bill:b1']]);
    });
    it('a payment taken off on one phone stays off', () => {
        const off = { ...base, payments: [], removedPaymentIds: ['p0'] };
        expect(mergeTwoCopies(off, changed).data).toMatchObject({ custName: 'Raja Mohan', payments: [], removedPaymentIds: ['p0'] });
        expect(mergeTwoCopies(changed, off).data).toMatchObject({ custName: 'Raja Mohan', payments: [], removedPaymentIds: ['p0'] });
    });
    it('nothing changed in the cloud: this phone’s change just waits to go up', () => {
        const plan = pull(changed, base);
        expect([plan.apply, plan.conflicts, plan.keepLocal]).toEqual([[], [], 1]);
    });
    it('a booking moved to another day while an advance is taken on another phone', () => {
        const moved = { ...base, date: '2027-01-03', updatedAt: '2026-12-28T06:00:00.000Z' };
        expect(pull(paid, moved, 'booking').apply[0].data).toMatchObject({ date: '2027-01-03', payments: [{ id: 'p0' }, { id: 'p1' }] });
    });
});

describe('money', () => {
    const rates = { slabBufferFt: 5, oldBoreRate: 40, baseDrillingRate: 90, slabRates: null, pvc7Rate: 400, pvc10Rate: 700, boreBataRate: 2000, gstPercentage: 18 };
    const s = { drillingType: 'repair', oldBoreDepth: 300, totalDepth: 0, baseDrillingRate: 90, pvc7Length: 0, pvc10Length: 0, collarCapCost: 0, transportSurveyCost: 0, customExtraAmount: 0, discountAmount: 0, advancePaidAmount: 0 };
    it('only the old bore cleaned: the flushing is charged', () => {
        expect(computeBillTotals(rates, s)).toMatchObject({ drillingCost: 12000, oldBoreCost: 12000, grandTotal: 14000 });
        expect(computeBillTotals({ ...rates, oldBoreRate: undefined }, s).grandTotal).toBe(14000);
        expect(computeBillTotals(rates, { ...s, totalDepth: 500 }).drillingCost).toBe(12000 + 100 * 100 + 100 * 120);
    });
    it('the first 4.75" card takes the bata of one bore, not of all three', () => {
        const slab = [{ start: 1, end: 300, defaultRate: 90, rate: 90 }];
        const bill = (more) => [{ billDate: '2026-12-01', snapshot: { boreDia: SMALL_DIA, totalDepth: 900, baseDrillingRate: 130, ...more } }];
        const bata = (more) => firstSmallCard({ rates: { slabRates: slab }, sample: slab, bills: bill(more) }).rates.boreBataRate;
        expect(bata({ boreBataCost: 4500, bores: [{ bata: 1500, totalDepth: 300 }, { bata: 1500, totalDepth: 300 }, { bata: 1500, totalDepth: 300 }] })).toBe(1500);
        expect(bata({ boreBataCost: 1200 })).toBe(1200);
    });
    it('To collect: two customers with the same name stay two', () => {
        const b = (id, phone, total, paid) => ({ id, custName: 'Ravi', custPhone: phone, billDate: '2026-12-01', payments: paid ? [pay(`x${id}`, paid)] : [], snapshot: { docType: 'INVOICE', grandTotal: total } });
        const r = collectReport({ bills: [b('1', '9000000001', 5000, 5000), b('2', '', 20000, 0), b('3', '9000000002', 10000, 0)], today: '2026-12-28' });
        expect(r.rows.map((x) => x[5]).sort()).toEqual([10000, 20000]);
    });
    it('an advance of a booking without a rig opens no wrong rig', () => {
        expect(holderFacts([], [{ rigId: 'none', payments: [pay('a', 100, { by: { id: 'u1' } })] }]).size).toBe(0);
    });
});

describe('hammers', () => {
    const tools = [{ id: 'H9', tool: 'hammer', size: '9', status: 'active' }, { id: 'H9b', tool: 'hammer', size: '9', status: 'active' }, { id: 'H6', tool: 'hammer', size: '6.5', status: 'active' }];
    const bill = (work) => [{ id: '1', billDate: '2026-12-10', snapshot: { docType: 'INVOICE', totalDepth: 500, pvc7Length: 60 }, work }];
    const feet = (work) => { const f = toolFeet(tools, bill(work)); return [f.H9.feet, f.H9b.feet, f.H6.feet]; };
    it('only the casing hammer picked: it gets the casing feet, the other 9" none, the 6.5" hammer counts as before', () => {
        expect(feet({ obHammerId: 'H9', obFeet: 60, hammerId: null })).toEqual([60, 0, 500]);
        expect(feet({ obHammerId: 'H9', obFeet: 60, hammerId: 'H6' })).toEqual([60, 0, 440]);
        expect(feet(null)).toEqual([60, 60, 500]);
    });
});

describe('commission kept by the agent (owner 28 Dec 2026: not money got)', () => {
    const b = { ...base, billDate: '2026-12-28', payments: [pay('p1', 46600), pay('agc_b1', 3400, { mode: 'Via agent', agentCommission: true })] };
    it('Home, Money and the payments report leave it out; the bill stays fully paid', () => {
        expect(gotIn([b], () => true)).toBe(46600);
        expect(moneyFor({ bills: [b], month: '2026-12' })).toMatchObject({ billed: 50000, got: 46600, toCollect: 0 });
        expect(paymentModes([b], { start: '2026-12-01', end: '2026-12-31' })).toEqual([{ mode: 'Cash', amount: 46600 }]);
        expect(paymentsReport({ bills: [b] }, { from: '2026-12-01', to: '2026-12-31' }).rows).toHaveLength(1);
        expect(dueOf(b)).toBe(0);
    });
});
