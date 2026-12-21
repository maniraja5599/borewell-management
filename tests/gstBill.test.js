import { describe, it, expect } from 'vitest';
import { gstSplit, gstLines, isTaxInvoice, posText } from '../src/core/gstTax.js';
import { computeBillTotals } from '../src/core/slabEngine.js';
import { gstRow, gstRows, gstSummary, filingSheets, monthRange, quarterRange, datesRange, addMonths, toolDate, posCell, B2CL_LIMIT } from '../src/features/gst/gstReport.js';
import { makeXlsx, crc32, colName } from '../src/features/gst/xlsx.js';

const rates = { gstPercentage: 18, pvc7Rate: 400, pvc10Rate: 700, boreBataRate: 2000, slabBufferFt: 5, baseDrillingRate: 90, slabs: [] };
const state = (extra = {}) => ({ drillingType: 'new', totalDepth: 0, oldBoreDepth: 0, baseDrillingRate: 90, pvc7Length: 0, pvc10Length: 0, collarCapCost: 0, transportSurveyCost: 0, customExtraAmount: 0, discountAmount: 0, advancePaidAmount: 0, extraItems: [], docType: 'INVOICE', ...extra });

describe('GST split', () => {
    it('same state: CGST + SGST, halves add up to the GST', () => {
        expect(gstSplit(12060, '33', '33')).toEqual({ gstMode: 'intra', cgstAmount: 6030, sgstAmount: 6030, igstAmount: 0 });
        const odd = gstSplit(12061, '33', '');
        expect(odd.cgstAmount + odd.sgstAmount).toBe(12061);
    });
    it('another state: IGST only', () => {
        expect(gstSplit(12060, '33', '29')).toEqual({ gstMode: 'inter', cgstAmount: 0, sgstAmount: 0, igstAmount: 12060 });
    });
    it('lines: old GST bills keep one line; new ones CGST/SGST or IGST', () => {
        expect(gstLines({ gstEnabled: true, gstPercentage: 18, gstAmount: 900 })).toEqual([{ label: 'GST (18%)', amount: 900 }]);
        expect(gstLines({ gstEnabled: true, gstPercentage: 18, gstMode: 'intra', cgstAmount: 450, sgstAmount: 450 }).map((l) => l.label)).toEqual(['CGST 9%', 'SGST 9%']);
        expect(gstLines({ gstEnabled: true, gstPercentage: 18, gstMode: 'inter', igstAmount: 900 })).toEqual([{ label: 'IGST 18%', amount: 900 }]);
        expect(gstLines({ gstEnabled: false })).toEqual([]);
    });
    it('tax invoice only for final bills with the new GST lines', () => {
        expect(isTaxInvoice({ gstEnabled: true, gstMode: 'intra', docType: 'INVOICE' })).toBe(true);
        expect(isTaxInvoice({ gstEnabled: true, gstMode: 'intra', docType: 'QUOTATION' })).toBe(false);
        expect(isTaxInvoice({ gstEnabled: true, docType: 'INVOICE' })).toBe(false);
        expect(posText({ posCode: '33', posName: 'Tamil Nadu' })).toBe('Tamil Nadu (33)');
    });
});

describe('computeBillTotals with GST', () => {
    const ctx = { supplierGstin: '33ABCDE1234F1Z7', supplierCode: '33', posCode: '33', posName: 'Tamil Nadu' };
    it('no business GSTIN: same result as before (no new fields)', () => {
        const a = computeBillTotals(rates, state({ pvc7Length: 10, gstEnabled: true }));
        const b = computeBillTotals(rates, state({ pvc7Length: 10, gstEnabled: true }), null);
        expect(b).toEqual(a);
        expect(a.gstMode).toBeUndefined();
    });
    it('GST off: no tax invoice fields even with a GSTIN', () => {
        expect(computeBillTotals(rates, state({ pvc7Length: 10 }), ctx).gstMode).toBeUndefined();
    });
    it('GST on with GSTIN: taxable, split, place of supply, SAC; total unchanged', () => {
        const plain = computeBillTotals(rates, state({ pvc7Length: 10, discountAmount: 1000, gstEnabled: true }));
        const r = computeBillTotals(rates, state({ pvc7Length: 10, discountAmount: 1000, gstEnabled: true }), ctx);
        expect(r.grandTotal).toBe(plain.grandTotal);
        expect(r.taxableAmount).toBe(4000 + 2000 - 1000);
        expect(r.gstAmount).toBe(900);
        expect(r).toMatchObject({ gstMode: 'intra', cgstAmount: 450, sgstAmount: 450, posCode: '33', sac: '995434', supplierGstin: '33ABCDE1234F1Z7' });
        const other = computeBillTotals(rates, state({ pvc7Length: 10, gstEnabled: true }), { ...ctx, posCode: '29', posName: 'Karnataka' });
        expect(other).toMatchObject({ gstMode: 'inter', igstAmount: 1080, posName: 'Karnataka' });
    });
});

const bill = (id, date, snap, extra = {}) => ({ id, billNo: `SM-${id}`, billDate: date, custName: `C${id}`, snapshot: { docType: 'INVOICE', gstEnabled: true, gstPercentage: 18, ...snap }, ...extra });
const intra = (taxable) => ({ gstMode: 'intra', taxableAmount: taxable, gstAmount: taxable * 0.18, cgstAmount: taxable * 0.09, sgstAmount: taxable * 0.09, posCode: '33', posName: 'Tamil Nadu' });
const dateOf = (b) => b.billDate;

describe('GST filing summary', () => {
    const history = [
        bill(101, '2026-12-01', intra(50000), { custGst: '27AAPFU0939F1ZV' }),
        bill(102, '2026-12-05', intra(60000)),
        bill(103, '2026-12-08', intra(40000)),
        bill(104, '2026-12-10', { gstMode: 'inter', taxableAmount: 150000, gstAmount: 27000, igstAmount: 27000, posCode: '29', posName: 'Karnataka' }),
        bill(105, '2026-12-11', { gstMode: 'inter', taxableAmount: 50000, gstAmount: 9000, igstAmount: 9000, posCode: '29', posName: 'Karnataka' }),
        bill(106, '2026-12-12', { grossSubtotal: 10000, discountAmount: 0, gstAmount: 1800 }), // old GST bill
        bill(107, '2026-11-30', intra(10000)), // other month
        bill(108, '2026-12-13', { gstEnabled: false }), // no GST
        { ...bill(109, '2026-12-14', intra(10000)), snapshot: { ...intra(10000), docType: 'QUOTATION', gstEnabled: true } } // quotation
    ];
    const rows = gstRows(history, monthRange('2026-12'), dateOf, '33');
    const sum = gstSummary(rows);
    it('only GST final bills of the period', () => {
        expect(rows.map((r) => r.billNo)).toEqual(['SM-101', 'SM-102', 'SM-103', 'SM-104', 'SM-105', 'SM-106']);
    });
    it('b2b, b2cl (other state above ₹1 lakh), b2cs by state', () => {
        expect(sum.b2b.map((r) => r.billNo)).toEqual(['SM-101']);
        expect(sum.b2cl.map((r) => r.billNo)).toEqual(['SM-104']);
        expect(B2CL_LIMIT).toBe(100000);
        expect(sum.b2cs.map((g) => [g.posCode, g.count, g.taxable])).toEqual([['29', 1, 50000], ['33', 3, 110000]]);
    });
    it('old GST bills: own state, half and half, marked', () => {
        const old = rows.find((r) => r.billNo === 'SM-106');
        expect(old).toMatchObject({ old: true, posCode: '33', posName: 'Tamil Nadu', taxable: 10000, cgst: 900, sgst: 900, igst: 0 });
        expect(sum.hasOld).toBe(true);
    });
    it('totals, SAC summary and bill numbers', () => {
        expect(sum.total.taxable).toBe(50000 + 60000 + 40000 + 150000 + 50000 + 10000);
        expect(sum.total.igst).toBe(36000);
        expect(sum.sac.map((s) => [s.type, s.count])).toEqual([['B2B', 1], ['B2C', 5]]);
        expect(sum.docs).toEqual([{ from: 'SM-101', to: 'SM-106', count: 6, cancelled: 0 }]);
    });
    it('only a right customer GSTIN makes it B2B', () => {
        expect(gstRow(bill(1, '2026-12-01', intra(1000), { custGst: '27AAPFU0939F1ZX' }), dateOf).custGstin).toBe('');
    });
    it('sheets in GSTR-1 order with the tool column names', () => {
        const sheets = filingSheets(sum, { name: 'Test', gstin: '33ABCDE1234F1Z7' }, monthRange('2026-12'));
        expect(sheets.map((s) => s.name)).toEqual(['Summary', 'b2b', 'b2cl', 'b2cs', 'hsn(b2b)', 'hsn(b2c)', 'docs', 'bills']);
        expect(sheets[1].rows[0].slice(0, 5)).toEqual(['GSTIN/UIN of Recipient', 'Receiver Name', 'Invoice Number', 'Invoice date', 'Invoice Value']);
        expect(sheets[1].rows[1].slice(0, 6)).toEqual(['27AAPFU0939F1ZV', 'C101', 'SM-101', '01-Dec-2026', 59000, '33-Tamil Nadu']);
    });
});

describe('periods', () => {
    it('month, quarter, dates', () => {
        expect(monthRange('2026-02')).toEqual({ from: '2026-02-01', to: '2026-02-28', label: 'February 2026' });
        expect(quarterRange('2026-11')).toEqual({ from: '2026-10-01', to: '2026-12-31', label: 'Oct–Dec 2026' });
        expect(quarterRange('2027-01').label).toBe('Jan–Mar 2027');
        expect(datesRange('2026-12-15', '2026-12-01').from).toBe('2026-12-01');
        expect(addMonths('2026-12', 1)).toBe('2027-01');
        expect(addMonths('2027-01', -3)).toBe('2026-10');
        expect(toolDate('2026-12-05')).toBe('05-Dec-2026');
        expect(posCell('33', '')).toBe('33-Tamil Nadu');
    });
});

describe('xlsx writer', () => {
    it('crc32 and column names', () => {
        expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xCBF43926);
        expect([colName(0), colName(25), colName(26), colName(27)]).toEqual(['A', 'Z', 'AA', 'AB']);
    });
    it('a zip with the workbook, styles and one file per sheet', () => {
        const bytes = makeXlsx([{ name: 'a', rows: [['x', 1], ['<&>', 2.5]] }, { name: 'b', rows: [['y']] }]);
        expect([...bytes.slice(0, 4)]).toEqual([0x50, 0x4B, 0x03, 0x04]);
        const text = new TextDecoder().decode(bytes);
        expect(text).toContain('xl/worksheets/sheet2.xml');
        expect(text).toContain('&lt;&amp;&gt;');
        expect(text).toContain('<v>2.5</v>');
        const eocd = bytes.length - 22;
        expect([...bytes.slice(eocd, eocd + 4)]).toEqual([0x50, 0x4B, 0x05, 0x06]);
    });
});
