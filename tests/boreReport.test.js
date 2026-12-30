import { describe, it, expect } from 'vitest';
import { hammerWord, boreReportData, monthReportData, billLines, billPipes, pipesIn, monthBills, monthTitle, addMonth, boreWhatsApp, monthWhatsApp } from '../src/features/report/boreReport.js';

const snap = (x = {}) => ({
    docType: 'INVOICE', drillingType: 'new', boreDia: '6.5"', totalDepth: 400,
    slabDetails: [{ slabIndex: 0, range: '0-300 ft', depth: 300, rate: 85, cost: 25500 }, { slabIndex: 1, range: '301-400 ft', depth: 100, rate: 95, cost: 9500 }],
    drillingCost: 35000, pvc7Length: 40, pvc7Rate: 380, pvc7Cost: 15200, pvc10Length: 20, pvc10Rate: 650, pvc10Cost: 13000,
    boreBataCost: 0, collarCapCost: 1200, transportSurveyCost: 2000, grossSubtotal: 66400, grandTotal: 66400, advancePaidAmount: 30000, ...x
});
const workers = [{ id: 'w1', name: 'Kumar', type: 'operator' }, { id: 'w2', name: 'Ravi', type: 'helper' }, { id: 'w3', name: 'Selvam', type: 'operator' }];
const tools = [{ id: 'b1', tool: 'bit', code: 'KB-1023', size: '6.5', newMm: 165 }, { id: 'h1', tool: 'hammer', size: '6.5', brand: 'Mission', code: '7' }];
const work = (x = {}) => ({ operatorId: 'w1', helperIds: ['w2'], compStart: 1245, compEnd: 1251.5, hammerId: 'h1', bits: [{ toolId: 'b1', mm: 161.5, atFt: null }], note: '', ...x });
const bill = (x = {}) => ({ id: 'x1', billNo: 'SM-101', billDate: '2026-12-20', createdAt: '2026-12-20T10:00:00Z', custName: 'Murugan', custPhone: '9842123456', custLocation: 'Pallipalayam', snapshot: snap(), payments: [{ date: '2026-12-20', amount: 30000, mode: 'Cash' }], work: work(), ...x });
const limits = { bitWarnMm: 160, hammerWarnFt: { '6.5': 10000 } };

describe('work report · one bore', () => {
    it('bill no, customer, depth, pipes and the bill amount with paid / balance', () => {
        const d = boreReportData(bill(), { workers, tools, limits, dieselPerHr: 62, pipeFt: 20 });
        expect(d.billNo).toBe('SM-101');
        expect(d.cust).toEqual({ name: 'Murugan', phone: '9842123456', site: 'Pallipalayam' });
        expect(d.booked).toBe('');
        expect(d.bore).toMatchObject({ type: 'New bore', depth: 400, repair: false });
        expect(d.pipes.map((p) => [p.key, p.ft, p.pipes])).toEqual([['c1', 40, 2], ['c2', 20, 1]]);
        expect(d.total).toBe(66400);
        expect(d.paid).toBe(30000);
        expect(d.due).toBe(36400);
        expect(d.lines.map((l) => l.amount)).toEqual([25500, 9500, 15200, 13000, 1200, 2000]);
    });
    it('job: hours, ft/hr, diesel, bit, hammer, team, and what needs attention', () => {
        const d = boreReportData(bill(), { workers, tools, limits, dieselPerHr: 62, compAlerts: [{ text: 'Oil + oil filter in 48 hrs' }] });
        expect(d.hours).toBe(6.5);
        expect(d.perHr).toBe(62);
        expect(d.diesel).toEqual({ perHr: 62, litres: 403, amount: null });
        expect(d.bits[0]).toMatchObject({ name: 'KB-1023', mm: 161.5, from: 40, ft: 360 }); // below the 40 ft casing
        expect(d.hammers[0]).toMatchObject({ ob: false, name: 'Mission No. 7', ft: 360 });
        expect(d.team).toEqual([{ name: 'Kumar', op: true }, { name: 'Ravi', op: false }]);
        expect(d.attention).toEqual(['Compressor · Oil + oil filter in 48 hrs', 'Balance ₹36,400 to collect · Murugan']);
    });
    it('bit at the warning size and a later payment show up', () => {
        const b = bill({ work: work({ bits: [{ toolId: 'b1', mm: 159.5 }] }), payments: [{ date: '2026-12-20', amount: 30000 }, { date: '2026-12-22', amount: 36400 }] });
        const d = boreReportData(b, { workers, tools, limits });
        expect(d.due).toBe(0);
        expect(d.attention).toEqual(['Bit KB-1023 · 159.5 mm · at your warning size (160 mm)']);
    });
    it('re-bore: only the new feet count for speed; no work details is still a report', () => {
        const b = bill({ snapshot: snap({ drillingType: 'repair', oldBoreDepth: 250, totalDepth: 420 }), work: work({ compStart: 100, compEnd: 103 }) });
        const d = boreReportData(b, { workers, tools, limits });
        expect(d.bore).toMatchObject({ type: 'Re-bore', oldDepth: 250, newFt: 170 });
        expect(d.perHr).toBe(57);
        expect(d.bits[0].ft).toBe(170);
        const none = boreReportData(bill({ work: undefined }), { workers, tools, limits });
        expect(none.hasWork).toBe(false);
        expect(none.hours).toBe(null);
        expect(none.bits).toEqual([]);
    });
    it('agent booking and removed people / tools', () => {
        const d = boreReportData(bill({ agent: { name: 'Raju' }, work: work({ operatorId: 'gone', hammerId: 'gone2' }) }), { workers, tools, limits });
        expect(d.booked).toBe('Raju');
        expect(d.team[0]).toEqual({ name: '(removed)', op: true });
        expect(hammerWord(d.hammers[0])).toBe('Hammer (removed)');
    });
    it('bill lines keep discount, GST and payment discount; 7″ "drilling only" has no pipe', () => {
        const { less } = billLines(snap({ discountAmount: 1000, gstEnabled: true, gstPercentage: 18, gstAmount: 500, paymentDiscount: 400 }));
        expect(less).toEqual([{ label: 'Discount', amount: -1000 }, { label: 'GST (18%)', amount: 500 }, { label: 'Discount on payment', amount: -400 }]);
        expect(billPipes(snap({ pvc7Mode: 'drill', pvc10Length: 0 }))).toEqual([{ key: 'c1', label: '7″ casing', ft: 40, pipes: 0, noPipe: true }]);
        expect(pipesIn(50, 20)).toBe(2.5);
    });
    it('WhatsApp text has the bill, the money and the job', () => {
        const t = boreWhatsApp(boreReportData(bill(), { workers, tools, limits, dieselPerHr: 62 }), { company: 'Sri Murugan Borewells' });
        expect(t).toContain('Bill #SM-101');
        expect(t).toContain('*400 ft*');
        expect(t).toContain('balance *₹36,400*');
        expect(t).toContain('6.5 hrs');
        expect(t).toContain('Team: Kumar (operator), Ravi');
    });
});

describe('work report · month', () => {
    const bills = [
        bill(),
        bill({ id: 'x2', billNo: 'SM-102', billDate: '2026-12-18', createdAt: '2026-12-18T09:00:00Z', custName: 'Kannan', snapshot: snap({ totalDepth: 450, pvc7Length: 60, pvc7Cost: 22800, pvc10Length: 0, pvc10Cost: 0, grandTotal: 72800 }), payments: [{ amount: 72800 }], work: work({ operatorId: 'w3', helperIds: [], compStart: 1235, compEnd: 1245 }) }),
        bill({ id: 'x3', billNo: 'SM-103', billDate: '2026-12-21', custName: 'Selvi', work: undefined, payments: [] }),
        bill({ id: 'q', billNo: 'Q1', snapshot: snap({ docType: 'QUOTATION' }) }),
        bill({ id: 'old', billNo: 'SM-090', billDate: '2026-11-30' }),
        bill({ id: 'del', billNo: 'SM-091', deleted: true }),
        bill({ id: 'r2', billNo: 'R2-1', rigId: 'rig2' })
    ];
    it('only final bills of the month and rig, oldest first', () => {
        expect(monthBills(bills, '2026-12').map((b) => b.billNo)).toEqual(['SM-102', 'SM-101', 'R2-1', 'SM-103']);
        expect(monthBills(bills, '2026-12', { rigId: 'rig2', rigOf: (b) => b.rigId || 'rig1' }).map((b) => b.billNo)).toEqual(['R2-1']);
    });
    it('rows, totals, pipes, operators, compressor and tools', () => {
        const d = monthReportData(bills, '2026-12', { workers, tools, limits, dieselPerHr: 62, pipeFt: 20, rigId: 'rig1', rigOf: (b) => b.rigId || 'rig1' });
        expect(d.rows.map((r) => [r.billNo, r.depth, r.p7, r.p10, r.total, r.due, r.hours, r.operator])).toEqual([
            ['SM-102', 450, 60, 0, 72800, 0, 10, 'Selvam'],
            ['SM-101', 400, 40, 20, 66400, 36400, 6.5, 'Kumar'],
            ['SM-103', 400, 40, 20, 66400, 66400, null, '']
        ]);
        expect(d.totals).toMatchObject({ bores: 3, depth: 1250, billed: 205600, collected: 102800, due: 102800, hours: 16.5, perHr: 52, missing: 1 });
        expect(d.pipes).toEqual([{ label: '7″ casing', ft: 140, pipes: 7, amount: 53200 }, { label: '10″ pipe', ft: 40, pipes: 2, amount: 26000 }]);
        expect(d.operators).toEqual([{ name: 'Selvam', bores: 1, feet: 450, perHr: 45, days: 1 }, { name: 'Kumar', bores: 1, feet: 400, perHr: 62, days: 1 }]);
        expect(d.compressor).toMatchObject({ from: 1235, to: 1251.5, hours: 16.5, perBore: 8.3, litres: 1023 });
        expect(d.tools.map((t) => [t.kind, t.name, t.monthFt])).toEqual([['bit', 'KB-1023', 750], ['hammer', 'Mission No. 7', 750]]);
        const txt = monthWhatsApp(d, { company: 'SM', rigName: 'Rig 1' });
        expect(txt).toContain('December 2026');
        expect(txt).toContain('To collect: *₹1,02,800*');
        expect(txt).toContain('1 bill without work details');
    });
    it('an empty month is still a report', () => {
        const d = monthReportData(bills, '2027-01', { workers, tools, limits });
        expect(d.rows).toEqual([]);
        expect(d.totals.bores).toBe(0);
        expect(d.totals.perHr).toBe(null);
    });
    it('month names and moving months', () => {
        expect(monthTitle('2026-12')).toBe('December 2026');
        expect(addMonth('2026-12', 1)).toBe('2027-01');
        expect(addMonth('2027-01', -1)).toBe('2026-12');
    });
});
