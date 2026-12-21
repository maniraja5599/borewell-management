// GST bills for filing (owner, 21 Dec 2026, canvas "DrillRig – GST bill" boards L1Tab / L2Download /
// L3Excel): the GST bills of a month, a quarter or any dates, added up the way GSTR-1 asks:
//  - b2b  : customer has a right GSTIN → one row per bill (Table 4)
//  - b2cl : no GSTIN, bore in another state, bill above ₹1 lakh → one row per bill (Table 5)
//  - b2cs : every other bill without GSTIN → added up by state and rate (Table 7)
//  - sac  : SAC 995434 summary, B2B and B2C apart (Table 12)
//  - docs : bill numbers used (Table 13)
// Older GST bills (saved before the tax invoice, one "GST 18%" line) count as the business's own
// state with CGST + SGST half each - the note in the file says to check them.
// Pure: no DOM.
import { checkGstin, stateOfGstCode } from '../customers/place.js';
import { SAC_BOREWELL, SAC_TEXT } from '../../core/gstTax.js';

export const B2CL_LIMIT = 100000; // GSTR-1 Table 5: inter-state bills to unregistered buyers above ₹1 lakh

const pad = (n) => String(n).padStart(2, '0');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const SHORT = MONTHS.map((m) => m.slice(0, 3));
const lastDay = (y, m) => new Date(y, m, 0).getDate(); // m = 1..12

/** 'YYYY-MM' of a 'YYYY-MM-DD' (or Date). */
export const monthOf = (ymd) => String(ymd || '').slice(0, 7);

/** { from, to, label } for a month 'YYYY-MM'. */
export function monthRange(ym) {
    const [y, m] = ym.split('-').map(Number);
    return { from: `${y}-${pad(m)}-01`, to: `${y}-${pad(m)}-${pad(lastDay(y, m))}`, label: `${MONTHS[m - 1]} ${y}` };
}

/** The GST quarter (Apr–Jun, Jul–Sep, Oct–Dec, Jan–Mar) holding a month 'YYYY-MM'. */
export function quarterRange(ym) {
    const [y, m] = ym.split('-').map(Number);
    const start = Math.floor((m - 1) / 3) * 3 + 1;
    const end = start + 2;
    return { from: `${y}-${pad(start)}-01`, to: `${y}-${pad(end)}-${pad(lastDay(y, end))}`, label: `${SHORT[start - 1]}–${SHORT[end - 1]} ${y}` };
}

/** 'YYYY-MM' moved by n months. */
export function addMonths(ym, n) {
    const [y, m] = ym.split('-').map(Number);
    const d = new Date(y, m - 1 + n, 1);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

/** "21 Dec 2026" */
export function dayText(ymd) {
    const [y, m, d] = String(ymd || '').split('-').map(Number);
    return y && m && d ? `${d} ${SHORT[m - 1]} ${y}` : '';
}

/** { from, to, label } for From–To dates. */
export function datesRange(from, to) {
    const [a, b] = from <= to ? [from, to] : [to, from];
    return { from: a, to: b, label: `${dayText(a)} – ${dayText(b)}` };
}

const isGstBill = (item) => (item?.snapshot?.docType || 'QUOTATION') === 'INVOICE' && Boolean(item?.snapshot?.gstEnabled);

/**
 * One GST bill as a filing row. dateOf(item) gives 'YYYY-MM-DD'; ownCode = the business's GST
 * state code today (used for older GST bills that did not keep one).
 */
export function gstRow(item, dateOf, ownCode = '') {
    const s = item.snapshot || {};
    const gst = Math.round(Number(s.gstAmount) || 0);
    const taxable = s.gstMode ? Math.round(Number(s.taxableAmount) || 0)
        : Math.max(0, Math.round((Number(s.grossSubtotal) || 0) - (Number(s.discountAmount) || 0)));
    const old = !s.gstMode;
    const posCode = s.posCode || ownCode || '';
    const inter = s.gstMode === 'inter';
    const cgst = old ? Math.round(gst / 2) : Math.round(Number(s.cgstAmount) || 0);
    const g = checkGstin(item.custGst || s.custGst || '');
    return {
        id: item.id,
        date: dateOf(item),
        billNo: String(item.billNo || ''),
        custName: item.custName && item.custName !== 'Walk-in Customer' ? item.custName : '',
        custPhone: item.custPhone || '',
        site: [item.custLocation, item.custDistrict ? `${item.custDistrict} Dt` : '', item.custState].filter(Boolean).join(', '),
        custGstin: g.ok ? g.value : '',
        posCode,
        posName: (old ? '' : s.posName) || stateOfGstCode(posCode) || '',
        inter,
        rate: Number(s.gstPercentage ?? 18),
        taxable,
        cgst: inter ? 0 : cgst,
        sgst: inter ? 0 : gst - cgst,
        igst: inter ? Math.round(Number(s.igstAmount) || gst) : 0,
        gst,
        value: taxable + gst, // invoice value (before any discount given at payment)
        total: Math.round(Number(s.grandTotal) || 0),
        old
    };
}

/** The GST bills between from and to (inclusive), oldest first, as rows. */
export function gstRows(history, { from, to }, dateOf, ownCode = '') {
    return (history || [])
        .filter(isGstBill)
        .map((item) => gstRow(item, dateOf, ownCode))
        .filter((r) => r.date >= from && r.date <= to)
        .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : billNoCompare(a.billNo, b.billNo)));
}

/** "SM-9" before "SM-10". */
export function billNoCompare(a, b) {
    return String(a).localeCompare(String(b), 'en', { numeric: true });
}

const add = (t, r) => {
    t.taxable += r.taxable; t.cgst += r.cgst; t.sgst += r.sgst; t.igst += r.igst; t.gst += r.gst; t.value += r.value; t.count += 1;
    return t;
};
const zero = () => ({ taxable: 0, cgst: 0, sgst: 0, igst: 0, gst: 0, value: 0, count: 0 });

/** Everything the filing needs, from the rows. */
export function gstSummary(rows) {
    const total = rows.reduce(add, zero());
    const b2b = rows.filter((r) => r.custGstin);
    const b2cl = rows.filter((r) => !r.custGstin && r.inter && r.value > B2CL_LIMIT);
    const b2csRows = rows.filter((r) => !r.custGstin && !(r.inter && r.value > B2CL_LIMIT));
    const groups = new Map();
    for (const r of b2csRows) {
        const key = `${r.posCode}|${r.rate}`;
        if (!groups.has(key)) groups.set(key, { posCode: r.posCode, posName: stateOfGstCode(r.posCode) || r.posName, rate: r.rate, ...zero() });
        add(groups.get(key), r);
    }
    const b2cs = [...groups.values()].sort((a, b) => a.posCode.localeCompare(b.posCode) || a.rate - b.rate);
    const sac = [
        { type: 'B2B', ...b2b.reduce(add, zero()) },
        { type: 'B2C', ...rows.filter((r) => !r.custGstin).reduce(add, zero()) }
    ].filter((x) => x.count > 0).map((x) => ({ sac: SAC_BOREWELL, text: SAC_TEXT, ...x }));
    const nos = rows.map((r) => r.billNo).filter(Boolean).sort(billNoCompare);
    const docs = nos.length ? [{ from: nos[0], to: nos[nos.length - 1], count: nos.length, cancelled: 0 }] : [];
    return { total, b2b, b2cl, b2cs, sac, docs, rows, hasOld: rows.some((r) => r.old) };
}

/** "33-Tamil Nadu" as GSTR-1 writes the place of supply. */
export const posCell = (code, name) => (code ? `${code}-${name || stateOfGstCode(code)}` : '');

/** "21-12-2026" as GSTR-1 writes dates. */
export const gstDate = (ymd) => { const [y, m, d] = String(ymd || '').split('-'); return y ? `${d}-${m}-${y}` : ''; };

/** "21-Dec-2026" as the GSTR-1 offline tool writes invoice dates. */
export const toolDate = (ymd) => { const [y, m, d] = String(ymd || '').split('-').map(Number); return y ? `${pad(d)}-${SHORT[m - 1]}-${y}` : ''; };

/**
 * The Excel sheets for the auditor: column names as in the GSTR-1 offline tool, then a plain list of
 * every GST bill. biz = { name, gstin }, range = { from, to, label }.
 */
export function filingSheets(sum, biz, range) {
    const t = sum.total;
    const hsnHead = ['HSN', 'Description', 'UQC', 'Total Quantity', 'Total Value', 'Rate', 'Taxable Value', 'Integrated Tax Amount', 'Central Tax Amount', 'State/UT Tax Amount', 'Cess Amount'];
    const hsnRow = (type) => sum.sac.filter((x) => x.type === type).map((x) => [x.sac, x.text, 'NA', 0, x.value, sum.rows[0]?.rate ?? 18, x.taxable, x.igst, x.cgst, x.sgst, 0]);
    const notes = [
        ['DrillRig · GST bills for filing'],
        ['Business', biz.name || ''],
        ['GSTIN', biz.gstin || ''],
        ['Period', range.label, `${toolDate(range.from)} to ${toolDate(range.to)}`],
        [],
        ['', 'Bills', 'Taxable value', 'CGST', 'SGST', 'IGST', 'Total GST', 'Bill value'],
        ['All GST bills', t.count, t.taxable, t.cgst, t.sgst, t.igst, t.gst, t.value],
        ['B2B (customer GSTIN)', sum.b2b.length, ...sumOf(sum.b2b)],
        ['B2C large (other state, above ₹1 lakh)', sum.b2cl.length, ...sumOf(sum.b2cl)],
        ['B2C others', sum.b2cs.reduce((s, g) => s + g.count, 0), ...sumOf(sum.b2cs)],
        [],
        ['SAC 995434 = water well drilling. Please confirm the SAC and rate with your auditor.'],
        ...(sum.hasOld ? [['Bills marked "old" in the bills sheet were saved before the tax invoice: counted as your own state, CGST + SGST half each. Please check them.']] : [])
    ];
    return [
        { name: 'Summary', rows: notes.map((r, i) => (i === 5 ? { cells: r, bold: true } : r)), widths: [44, 16, 16, 12, 12, 12, 14, 14] },
        {
            name: 'b2b',
            rows: [
                ['GSTIN/UIN of Recipient', 'Receiver Name', 'Invoice Number', 'Invoice date', 'Invoice Value', 'Place Of Supply', 'Reverse Charge', 'Applicable % of Tax Rate', 'Invoice Type', 'E-Commerce GSTIN', 'Rate', 'Taxable Value', 'Cess Amount', 'IGST', 'CGST', 'SGST'],
                ...sum.b2b.map((r) => [r.custGstin, r.custName, r.billNo, toolDate(r.date), r.value, posCell(r.posCode, r.posName), 'N', '', 'Regular B2B', '', r.rate, r.taxable, 0, r.igst, r.cgst, r.sgst])
            ],
            widths: [20, 24, 14, 13, 13, 20, 9, 9, 12, 10, 6, 13, 8, 11, 11, 11]
        },
        {
            name: 'b2cl',
            rows: [
                ['Invoice Number', 'Invoice date', 'Invoice Value', 'Place Of Supply', 'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount', 'E-Commerce GSTIN', 'IGST'],
                ...sum.b2cl.map((r) => [r.billNo, toolDate(r.date), r.value, posCell(r.posCode, r.posName), '', r.rate, r.taxable, 0, '', r.igst])
            ],
            widths: [14, 13, 13, 20, 9, 6, 13, 8, 10, 11]
        },
        {
            name: 'b2cs',
            rows: [
                ['Type', 'Place Of Supply', 'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount', 'E-Commerce GSTIN', 'IGST', 'CGST', 'SGST', 'Bills'],
                ...sum.b2cs.map((g) => ['OE', posCell(g.posCode, g.posName), '', g.rate, g.taxable, 0, '', g.igst, g.cgst, g.sgst, g.count])
            ],
            widths: [6, 20, 9, 6, 13, 8, 10, 11, 11, 11, 7]
        },
        { name: 'hsn(b2b)', rows: [hsnHead, ...hsnRow('B2B')], widths: [9, 20, 6, 8, 13, 6, 13, 12, 12, 12, 8] },
        { name: 'hsn(b2c)', rows: [hsnHead, ...hsnRow('B2C')], widths: [9, 20, 6, 8, 13, 6, 13, 12, 12, 12, 8] },
        {
            name: 'docs',
            rows: [
                ['Nature of Document', 'Sr. No. From', 'Sr. No. To', 'Total Number', 'Cancelled'],
                ...sum.docs.map((d) => ['Invoices for outward supply', d.from, d.to, d.count, d.cancelled])
            ],
            widths: [28, 14, 14, 12, 10]
        },
        {
            name: 'bills',
            rows: [
                ['Date', 'Bill no', 'Customer', 'Mobile', 'Bore site', 'Customer GSTIN', 'Place of supply', 'Taxable value', 'CGST', 'SGST', 'IGST', 'Total GST', 'Bill value', 'Note'],
                ...sum.rows.map((r) => [gstDate(r.date), r.billNo, r.custName, r.custPhone, r.site, r.custGstin, posCell(r.posCode, r.posName), r.taxable, r.cgst, r.sgst, r.igst, r.gst, r.value, r.old ? 'old' : '']),
                { cells: ['Total', '', '', '', '', '', '', t.taxable, t.cgst, t.sgst, t.igst, t.gst, t.value, ''], bold: true }
            ],
            widths: [11, 12, 22, 14, 26, 18, 18, 13, 11, 11, 11, 11, 13, 6]
        }
    ];
}

function sumOf(list) {
    const s = list.reduce((a, r) => { a[0] += r.taxable; a[1] += r.cgst; a[2] += r.sgst; a[3] += r.igst; a[4] += r.gst; a[5] += r.value; return a; }, [0, 0, 0, 0, 0, 0]);
    return s;
}
