import { describe, it, expect } from 'vitest';
import { periodRange, billsReport, paymentsReport, collectReport, expensesReport, dealersReport, staffReport, workReport, reportSheets, reportPdf } from '../src/features/reports/reportRows.js';
import { dealerBooks } from '../src/features/dealers/dealerMath.js';
import { makeXlsx } from '../src/features/gst/xlsx.js';

const TODAY = '2026-12-23';
const r = periodRange('month', TODAY);
const bill = (id, day, total, paid, extra = {}) => ({ id, billNo: id, billDate: day, custName: `Cust ${id}`, custPhone: '9800000001', rigId: 'r1',
    snapshot: { docType: 'INVOICE', grandTotal: total, totalDepth: 400 }, payments: paid.map(([date, amount, mode]) => ({ date, amount, mode })), ...extra });
const BILLS = [
    bill('SM-10', '2026-12-05', 50000, [['2026-12-05', 20000, 'Cash'], ['2026-12-20', 10000, 'UPI']]),
    bill('SM-9', '2026-12-05', 40000, [['2027-01-02', 40000, 'UPI']]),
    bill('SM-2', '2026-08-01', 30000, [['2026-12-01', 5000, 'Cash']]),
    { ...bill('Q-1', '2026-12-06', 99999, []), snapshot: { docType: 'QUOTATION', grandTotal: 99999 } },
    { ...bill('SM-11', '2026-12-07', 1000, []), deleted: true }, null
];

describe('Reports: dates', () => {
    it('month, last month, 3 months, April to March', () => {
        expect(r).toEqual({ from: '2026-12-01', to: TODAY, label: '1 Dec 2026 to 23 Dec 2026' });
        expect(periodRange('last', '2027-01-15')).toMatchObject({ from: '2026-12-01', to: '2026-12-31' });
        expect(periodRange('last', '2026-03-31')).toMatchObject({ from: '2026-02-01', to: '2026-02-28' });
        expect(periodRange('three', '2027-01-15').from).toBe('2026-11-01');
        expect(periodRange('year', TODAY).from).toBe('2026-04-01');
        expect(periodRange('year', '2027-02-10').from).toBe('2026-04-01');
        expect(periodRange('dates', TODAY, { from: '2026-12-10', to: '2026-12-02' })).toMatchObject({ from: '2026-12-02', to: '2026-12-10' });
    });
});

describe('Reports: bills and money', () => {
    it('all bills: final bills only, SM-9 before SM-10, foot under the right columns', () => {
        const x = billsReport({ bills: BILLS, rigName: () => 'Rig 1' }, r);
        expect(x.rows.map((l) => l[1])).toEqual(['SM-9', 'SM-10']);
        expect(x.totals.map((t) => t[1])).toEqual(['2', '₹90,000', '₹20,000']);
        for (const rep of [x, billsReport({ bills: BILLS }, r)]) {
            expect(rep.foot).toHaveLength(rep.cols.length);
            expect(rep.foot[rep.cols.findIndex((c) => c.label === 'Bill total')]).toBe(90000);
            for (const row of rep.rows) expect(row).toHaveLength(rep.cols.length);
        }
    });
    it('payments: by the day the money came, also on an older bill', () => {
        const x = paymentsReport({ bills: BILLS }, r);
        expect(x.rows.map((l) => [l[0], l[5]])).toEqual([['2026-12-01', 5000], ['2026-12-05', 20000], ['2026-12-20', 10000]]);
        expect(x.foot[5]).toBe(35000);
        expect(x.more[0].rows).toEqual([['Cash', 2, 25000], ['UPI', 1, 10000]]);
    });
    it('to collect: every open bill, whatever its date', () => {
        const x = collectReport({ bills: BILLS, today: TODAY });
        expect(x.foot[5]).toBe(45000);
        expect(x.more[0].rows).toHaveLength(2);
        expect(x.more[0].foot).toHaveLength(x.more[0].cols.length);
    });
});

const CASH = [
    { id: 'd1', type: 'diesel', date: '2026-12-02', litres: 100, bunk: 'KP Bunk', amount: 0, dueAmount: 9500, payLater: true, rigId: 'r1', createdAt: '2026-12-02T08:00:00Z' },
    { id: 'p1', type: 'expense', category: 'diesel_bunk', categoryLabel: 'Diesel (bunk paid)', amount: 6000, date: '2026-12-20', dealer: 'KP Bunk', dealerPay: true, paidBy: 'upi', rigId: 'r1', createdAt: '2026-12-20T08:00:00Z' },
    { id: 'f1', type: 'expense', category: 'food', categoryLabel: 'Food', amount: 500, date: '2026-12-03', paidBy: 'cash' },
    { id: 'i1', type: 'in', amount: 9999, date: '2026-12-03' },
    { id: 'w1', type: 'advance', workerId: 'w1', workerName: 'Kumar', amount: 1000, date: '2026-12-04', paidBy: 'cash' }
];

describe('Reports: expenses, dealers', () => {
    it('diesel on credit counts on the day the bunk is paid, once', () => {
        const x = expensesReport({ cash: CASH }, r);
        expect(x.foot.at(-1)).toBe(7500);
        expect(x.count).toBe(3);
        expect(x.note).toMatch(/1 diesel bill on credit/);
        expect(x.more[0].rows.map((g) => g[0])).toContain('Diesel');
        expect(expensesReport({ cash: CASH, rig: 'r1' }, r).foot.at(-1)).toBe(6000);
    });
    const books = dealerBooks({ cash: CASH, dealers: [{ id: 'x', name: 'Old Shop', opening: { amount: 700, date: '2026-01-01' }, createdAt: '2026-01-01T00:00:00Z' }], tools: [{ id: 't', tool: 'bit', from: 'Bits Co', price: 9000, purchasedOn: '2026-11-10' }] });
    it('all dealers: what was owed at the end of the dates', () => {
        const x = dealersReport({ books, today: TODAY }, r);
        expect(x.rows.map((l) => [l[0], l[6], l[7], l[8]])).toEqual([['KP Bunk', 9500, 6000, 3500], ['Old Shop', 0, 0, 700]]);
        expect(x.totals.map((t) => t[1])).toEqual(['₹9,500', '₹6,000', '₹4,200']);
        expect(dealersReport({ books, today: TODAY, kind: 'diesel' }, r).count).toBe(1);
        // up to 10 Dec the bunk was not paid yet
        expect(dealersReport({ books, today: TODAY, kind: 'diesel' }, periodRange('dates', TODAY, { from: '2026-12-01', to: '2026-12-10' })).foot[8]).toBe(9500);
    });
    it('one dealer: balance before + lines = to pay at the end', () => {
        const key = books.find((b) => b.name === 'KP Bunk').key;
        const x = dealersReport({ books, today: TODAY, dealer: key, rigName: () => 'Rig 1' }, periodRange('dates', TODAY, { from: '2026-12-10', to: TODAY }));
        expect(x.rows.map((l) => l.at(-1))).toEqual([9500, 3500]);
        expect(x.foot).toHaveLength(x.cols.length);
        for (const row of x.rows) expect(row).toHaveLength(x.cols.length);
        expect(dealersReport({ books, today: TODAY, dealer: 'gone' }, r).count).toBe(0);
    });
});

describe('Reports: staff, work, files', () => {
    const workers = [{ id: 'w1', name: 'Kumar', type: 'operator', dailyWage: 800, wages: [{ from: '2026-01-01', perDay: 800 }], rigId: 'r1' }, { id: 'w2', name: 'Left', type: 'helper', status: 'left' }];
    const attendance = ['2026-11-30', '2026-12-01', '2026-12-02'].map((date) => ({ id: date, workerId: 'w1', date, status: 'present' }));
    it('staff: salary, given, balance; one person adds up line by line', () => {
        const all = staffReport({ workers, attendance, cash: CASH }, r);
        expect(all.rows).toHaveLength(1);
        const [, , , days, salary, advance, , balance] = all.rows[0];
        expect(days).toBe(2);
        expect(balance).toBe(Math.round(salary * 1.5) - advance);
        const one = staffReport({ workers, attendance, cash: CASH, worker: 'w1' }, r);
        expect(one.rows.at(-1).at(-1)).toBe(balance);
        expect(one.foot.at(-1)).toBe(balance);
        for (const row of one.rows) expect(row).toHaveLength(one.cols.length);
        expect(staffReport({ workers, attendance, cash: CASH, worker: 'none' }, r).count).toBe(0);
    });
    it('work log: hours, feet per hour and diesel; a bill with no details does not break it', () => {
        const x = workReport({ bills: [{ ...BILLS[0], work: { compStart: 100, compEnd: 104, operatorId: 'w1', bits: [{ toolId: 'zz' }] } }, BILLS[1]], workers, perHr: () => 60 }, r);
        const done = x.rows.find((l) => l[1] === 'SM-10');
        expect(done.slice(5, 10)).toEqual([400, 4, 100, 240, 'Kumar']);
        expect(x.foot).toHaveLength(x.cols.length);
        expect(x.note).toMatch(/1 bill has no work details/);
    });
    it('work log: a bill with three bores counts three (like Home and Money); a re-bore says which feet are counted', () => {
        const many = { ...BILLS[0], id: 'm', billNo: 'SM-30', snapshot: { ...BILLS[0].snapshot, drillingType: 'new', totalDepth: 900, bores: [{ totalDepth: 200 }, { totalDepth: 300 }, { totalDepth: 400 }] } };
        const re = { ...BILLS[0], id: 'r', billNo: 'SM-31', snapshot: { ...BILLS[0].snapshot, drillingType: 'repair', oldBoreDepth: 300, totalDepth: 500 } };
        const x = workReport({ bills: [many, re] }, r);
        expect(x.totals.slice(0, 2)).toEqual([['Bores', '4', ''], ['Feet', '1,100', '']]);
        expect(x.count).toBe(2);
        expect(x.rows.map((l) => l[4]).sort()).toEqual(['3 bores', 'Re-bore']);
        expect(x.note).toMatch(/re-bore counts its new feet only/);
    });
    it('empty app: every report answers with nothing, never an error', () => {
        for (const x of [billsReport({}, r), paymentsReport({}, r), collectReport({ today: TODAY }), expensesReport({}, r), dealersReport({ today: TODAY }, r), staffReport({}, r), workReport({}, r)]) {
            expect(x.count).toBe(0);
            expect(makeXlsx(reportSheets(x, { title: 'T', period: 'P', today: TODAY })).length).toBeGreaterThan(500);
        }
    });
    it('PDF leaves the Excel-only columns out and shows ₹', () => {
        const p = reportPdf(billsReport({ bills: BILLS }, r), { title: 'All bills', company: 'C', period: r.label });
        expect(p.cols.map((c) => c.label)).not.toContain('GST in bill');
        expect(p.rows[0]).toHaveLength(p.cols.length);
        expect(p.rows[0]).toContain('₹40,000');
        expect(p.rows[0][0]).toBe('05-12-2026');
    });
    it('bulk: 20,000 bills and 20,000 entries within a second or two', () => {
        const many = Array.from({ length: 20000 }, (_, i) => bill(`SM-${i}`, `2026-${String(4 + (i % 9)).padStart(2, '0')}-11`, 50000, [['2026-12-05', 20000, 'Cash']]));
        const cash = Array.from({ length: 20000 }, (_, i) => ({ id: `c${i}`, type: 'diesel', date: '2026-12-02', litres: 10, bunk: `Bunk ${i % 100}`, amount: 950 }));
        const y = periodRange('year', TODAY);
        const t = Date.now();
        const x = billsReport({ bills: many }, y);
        expect(x.count).toBe(20000);
        expect(makeXlsx(reportSheets(x, { title: 'All bills', period: y.label, today: TODAY })).length).toBeGreaterThan(1e6);
        expect(dealersReport({ books: dealerBooks({ cash }), today: TODAY }, y).count).toBe(100);
        expect(Date.now() - t).toBeLessThan(8000);
    });
});
