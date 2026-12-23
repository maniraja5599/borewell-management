import { describe, it, expect } from 'vitest';
import { hiredReport } from '../src/features/reports/hiredReport.js';
import { reportSheets, reportPdf, periodRange } from '../src/features/reports/reportRows.js';
import { hireBooks, toPay, RIG_MODE } from '../src/features/hire/hireMath.js';
import { makeXlsx } from '../src/features/gst/xlsx.js';

const TODAY = '2026-12-24';
const r = periodRange('month', TODAY);
const RATES = { kind: 'flat', perFt: 80, slabs: [], bata: 2000, casing1: 350, casing2: 600, pvc5: 250 };
const bill = (no, day, name, place, ft, total, hire, x = {}) => ({ id: `b${no}`, billNo: `AB-${no}`, billDate: day, createdAt: `${day}T09:00:00Z`, custName: name, custLocation: place, custPhone: '9842700077',
    snapshot: { docType: 'INVOICE', totalDepth: ft, pvc7Length: 40, grandTotal: total, ...(x.snap || {}) },
    hire: { id: hire, name: hire, rates: RATES, pipe: { casing1: 'mine', casing2: 'mine', pvc5: 'mine' }, pipeRate: { casing1: x.price ?? 5000 }, pipeFt: 20, cost: ft * 80 + 2000, pipes: 2, pipeCost: (x.price ?? 5000) * 2 }, payments: x.pays || [] });
const pay = (id, day, amount, hireId, paidBy = 'cash', note = '') => ({ id, type: 'expense', category: 'rig_hire', amount, date: day, createdAt: `${day}T12:00:00Z`, hirePay: true, hireId, hireName: hireId, paidBy, ...(note ? { hireNote: note } : {}) });
const RIGS = [{ id: 'h1', hire: true, name: 'Sri Vinayaga', phone: '9843011223', place: 'Namakkal', rates: RATES }, { id: 'h2', hire: true, name: 'Kongu Rigs', place: 'Rasipuram', rates: RATES }, { id: 'h3', hire: true, name: 'Quiet Rig', rates: RATES }];
const BILLS = [
    bill(161, '2026-12-05', 'Selvi Farms', 'Salem', 450, 56000, 'h1'), bill(165, '2026-12-12', 'Ravi', 'Attur', 600, 72000, 'h1'),
    bill(169, '2026-12-23', 'Kumar', 'Rasipuram', 500, 62000, 'h1', { pays: [{ id: 'p1', date: '2026-12-23', createdAt: '2026-12-23T18:00:00Z', amount: 20000, mode: RIG_MODE, toRig: 'h1' }, { id: 'p2', date: '2026-12-23', amount: 10000, mode: 'Cash' }] }),
    bill(170, '2026-12-20', 'Mani', 'Salem', 300, 40000, 'h2'), { ...bill(171, '2026-12-20', 'Gone', 'Salem', 900, 99999, 'h1'), deleted: true }
];
const CASH = [pay('c1', '2026-12-06', 38000, 'h1', 'upi', 'my own secret note'), pay('c2', '2026-12-14', 40000, 'h1'), pay('c3', '2026-12-21', 10000, 'h1'), pay('c4', '2026-12-21', 30000, 'h2')];
const books = (x = {}) => hireBooks({ rigs: RIGS, bills: BILLS, cash: CASH, ...x });
const about = { title: 'Rig account', company: 'Test', period: r.label, choice: 'Sri Vinayaga', today: TODAY };
const straight = (rep) => { for (const s of [rep, ...(rep.more || [])]) { for (const row of [...s.rows, ...(s.foot ? [s.foot] : [])]) expect(row).toHaveLength(s.cols.length); } };

describe('the file for one rig', () => {
    const rep = hiredReport({ books: books(), rig: 'h1' }, r);
    it('its bores and payments with the balance after each, as on the canvas', () => {
        expect(rep.rows).toEqual([
            ['2026-12-05', 'Salem bore', 450, 38000, '', 38000], ['2026-12-06', 'Paid by UPI', '', '', 38000, 0], ['2026-12-12', 'Attur bore', 600, 50000, '', 50000], ['2026-12-14', 'Paid by cash', '', '', 40000, 10000],
            ['2026-12-21', 'Paid by cash', '', '', 10000, 0], ['2026-12-23', 'Rasipuram bore', 500, 42000, '', 42000], ['2026-12-23', 'Kumar paid you', '', '', 20000, 22000]]);
        expect(rep.foot).toEqual(['Total', '', 1550, 130000, 108000, 22000]);
        expect(rep.head.map((h) => h[1])).toEqual(['3', '1,550 ft', '₹1,30,000', '₹1,08,000', '₹22,000']);
        straight(rep);
    });
    it('never holds the party price, the profit, a bill number, a mobile or my note', () => {
        for (const out of [JSON.stringify(reportSheets(rep, about)), JSON.stringify(reportPdf(rep, about)), Buffer.from(makeXlsx(reportSheets(rep, about))).toString('latin1')]) {
            expect(out).not.toMatch(/62,?000|72,?000|56,?000|AB-1|98427|secret|rofit|arty bill/);
        }
    });
    it('same balance as the rig page', () => expect(rep.foot[5]).toBe(books().find((b) => b.id === 'h1').due));
    it('what was left before the dates comes first; the old balance is always before', () => {
        const rigs = [{ ...RIGS[0], opening: { amount: 5000, date: '2026-12-23' } }];
        const x = hiredReport({ books: books({ rigs }), rig: 'h1' }, { from: '2026-12-10', to: '2026-12-13' });
        expect(x.rows).toEqual([['2026-12-10', 'Balance before', '', '', '', 5000], ['2026-12-12', 'Attur bore', 600, 50000, '', 55000]]);
        expect(x.foot).toEqual(['Total', '', 600, 50000, 0, 55000]);
    });
    it('an advance is not called a balance', () => {
        const x = hiredReport({ books: books({ bills: [] }), rig: 'h2' }, r);
        expect(x.totals[2]).toEqual(['Advance', '₹30,000', 'ok']);
        expect(x.head[4]).toEqual(['Advance with you', '₹30,000']);
    });
    it('nothing in the dates, or a rig that is gone: an empty file that cannot be made', () => {
        expect(hiredReport({ books: books(), rig: 'h3' }, r).count).toBe(0);
        expect(hiredReport({ books: books(), rig: 'nobody' }, r).count).toBe(0);
        expect(hiredReport({ books: [] }, r).count).toBe(0);
    });
    it('a re-bore and several bores say so', () => {
        const b = [bill(1, '2026-12-02', 'A', 'Omalur', 500, 1, 'h1', { snap: { drillingType: 'repair', oldBoreDepth: 300 } })];
        expect(hiredReport({ books: books({ bills: b, cash: [] }), rig: 'h1' }, r).rows[0].slice(1, 3)).toEqual(['Omalur re-bore', 200]);
    });
});

describe('my own copy', () => {
    it('profit of each bore adds up: 8,000 + 12,000 + 10,000', () => {
        const rep = hiredReport({ books: books(), rig: 'h1', me: true }, r);
        expect(rep.rows.map((x) => x[x.length - 1])).toEqual([8000, 12000, 10000]);
        expect(rep.foot).toEqual(['Total', '', '', '', 1550, 190000, 130000, 30000, 30000]);
        expect(rep.more[0].foot[3]).toBe(108000);
        expect(rep.hint).toMatch(/3 bills, 4 payments/);
        straight(rep);
    });
    it('GST has its own column and is not profit; a pipe without a price is told', () => {
        const b = [bill(1, '2026-12-02', 'A', 'Omalur', 500, 70800, 'h1', { price: 0, snap: { gstEnabled: true, gstAmount: 10800 } })];
        const rep = hiredReport({ books: books({ bills: b, cash: [] }), rig: 'h1', me: true }, r);
        expect(rep.cols.map((c) => c.label)).toContain('GST');
        expect(rep.foot.slice(5)).toEqual([70800, 10800, 42000, 0, 18000]);
        expect(rep.note).toMatch(/price of my pipes is not known/);
        straight(rep);
    });
});

describe('all rigs', () => {
    const rep = hiredReport({ books: books(), me: true }, r);
    it('one line for each rig that has something, the most to pay first', () => {
        expect(rep.rows.map((x) => [x[0], x[3], x[4], x[5], x[6], x[7]])).toEqual([['Sri Vinayaga', 3, 1550, 130000, 108000, 22000], ['Kongu Rigs', 1, 300, 26000, 30000, -4000]]);
        expect(rep.totals[2]).toEqual(['To pay', '₹22,000', 'owe']);
        expect(rep.head).toContainEqual(['My advance', '₹4,000']);
        expect(toPay(books()).total).toBe(22000);
        straight(rep);
    });
    it('the second sheet has every line and the same totals', () => {
        const m = rep.more[0];
        expect(m.rows).toHaveLength(9);
        expect(m.foot).toEqual(['Total', '', '', '', 1850, 156000, 138000]);
        for (const i of [4, 5, 6]) expect(m.rows.reduce((t, x) => t + x[i], 0)).toBe(m.foot[i]);
    });
    it('5,000 bills are quick', () => {
        const many = Array.from({ length: 5000 }, (_, i) => bill(i, `2026-12-${String((i % 24) + 1).padStart(2, '0')}`, 'A', 'Salem', 400, 50000, i % 2 ? 'h1' : 'h2'));
        const b = books({ bills: many }); const t = performance.now();
        hiredReport({ books: b }, r); hiredReport({ books: b, rig: 'h1' }, r); hiredReport({ books: b, rig: 'h1', me: true }, r);
        expect(performance.now() - t).toBeLessThan(1500);
    });
});
