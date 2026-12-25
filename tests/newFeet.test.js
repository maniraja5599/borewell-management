// Owner, 23 Dec 2026: a re-bore counts only its new feet in every total, and GST is not profit.
// The server's feet (SQL 0054) must match the app's. Compressor colours and "My mobile number" rules too.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { newFeet } from '../src/core/bores.js';
import { workFor, todayFor } from '../src/features/home/homeMath.js';
import { summarize, trend } from '../src/features/report/reportMath.js';
import { feetDrilled } from '../src/features/stock/stockHubMath.js';
import { billsReport } from '../src/features/reports/reportRows.js';
import { newDrillFeet } from '../src/features/work/workMath.js';
import { billFeet } from '../src/features/tools/toolLife.js';
import { drilledFeet } from '../src/features/report/workReport.js';
import { moneyFor, profitSum, profitTrend } from '../src/features/money/moneyMath.js';
import { makeVehicle } from '../src/features/units/unitMath.js';
import { COMP_COLORS, svg3d } from '../src/ui/icons3d.js';
import { COMP_COLOR_LIST, compColor } from '../src/ui/compressorArt.js';
import { checkMyPhone } from '../src/features/account/myNumber.js';
import { showMobile } from '../src/core/phone.js';

const S = (x) => ({ docType: 'INVOICE', drillingType: 'new', grandTotal: 60000, ...x });
const RE = S({ drillingType: 'repair', oldBoreDepth: 300, totalDepth: 600 });
const SNAPS = [
    [S({ totalDepth: 540 }), 540],
    [RE, 300],
    [S({ drillingType: 'repair', oldBoreDepth: 300, totalDepth: 0 }), 0],       // flushing only
    [S({ drillingType: 'repair', oldBoreDepth: 700, totalDepth: 600 }), 0],     // typed wrong: never below 0
    [S({ drillingType: 'repair', totalDepth: '450' }), 450],                    // old bill: no old depth, number as text
    [S({ oldBoreDepth: 200, totalDepth: 500 }), 500],                           // a new bore keeps no old part
    [S({ totalDepth: 1000, bores: [{ totalDepth: 400 }, { totalDepth: 600 }] }), 1000],
    // one bore flushed only, the other 300 → 600: 300 new, not 600 − 600
    [S({ drillingType: 'repair', oldBoreDepth: 600, totalDepth: 600, bores: [{ oldBoreDepth: 300, totalDepth: 0 }, { oldBoreDepth: 300, totalDepth: 600 }] }), 300],
    [{}, 0], [undefined, 0]
];
const day = '2026-12-10';
const B = (id, snapshot, x = {}) => ({ id, billNo: id, billDate: day, custName: id, custLocation: 'Rasipuram', snapshot, payments: [], ...x });
const BILLS = [B('n', S({ totalDepth: 500 })), B('r', RE)];

describe('new feet', () => {
    it('one rule', () => { for (const [s, ft] of SNAPS) expect(newFeet(s), JSON.stringify(s)).toBe(ft); });
    it('every total uses it: 500 + 300, not 1,100', () => {
        expect(workFor({ bills: BILLS, month: '2026-12' })).toMatchObject({ feet: 800, bores: 2, avgDepth: 550, perFt: 150 });
        expect(todayFor({ bills: BILLS, day }).feet).toBe(800);
        expect(summarize(BILLS)).toMatchObject({ feet: 800, avgDepth: 550 });
        expect(trend(BILLS, { start: day, end: day }).buckets[0].feet).toBe(800);
        expect(feetDrilled(BILLS, { month: '2026-12' })).toBe(800);
        const r = billsReport({ bills: BILLS }, { from: day, to: day });
        const k = r.cols.findIndex((c) => c.label === 'Feet drilled');
        expect(r.rows.map((x) => x[k])).toEqual([500, 300]);
        expect(r.foot).toContain(800);
        expect(r.note).toMatch(/only the new feet/);
        for (const f of [newDrillFeet, (s) => billFeet({ snapshot: s }), (s) => drilledFeet({ snapshot: s })]) expect(f(RE)).toBe(300);
    });
});

describe('SQL 0054 counts the same feet as the app', () => {
    let db;
    beforeAll(async () => {
        db = new PGlite();
        const sql = readFileSync(new URL('../supabase/drillrig/0054_new_feet.sql', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
        const old = readFileSync(new URL('../supabase/drillrig/0008_admin_business_data.sql', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
        const pick = (t, n) => { const i = t.indexOf(`create or replace function ${n}(`); return t.slice(i, t.indexOf('$$;', i) + 3); };
        await db.exec(`create schema drillrig; ${pick(old, 'drillrig.json_num')} ${pick(old, 'drillrig.bill_depth')} ${pick(sql, 'drillrig.bill_new_feet')}`);
    }, 60000);
    it('for every kind of bill', async () => {
        for (const [s, ft] of SNAPS) {
            const { rows } = await db.query('select drillrig.bill_new_feet($1::jsonb) as ft', [JSON.stringify({ snapshot: s || {} })]);
            expect(Number(rows[0].ft), JSON.stringify(s)).toBe(ft);
        }
    });
});

describe('profit without GST', () => {
    const gst = B('g', S({ grandTotal: 118000, totalDepth: 500, gstEnabled: true, gstAmount: 18000 }));
    const cash = [{ type: 'diesel', amount: 40000, date: day }];
    it('GST goes to the government', () => {
        const x = moneyFor({ bills: [gst], cash, month: '2026-12' });
        expect(x).toMatchObject({ billed: 118000, gst: 18000, spent: 40000, profit: 60000, toCollect: 118000 });
        expect(profitSum(x)).toBe('Billed ₹1,18,000 − GST ₹18,000 − Spent ₹40,000');
        expect(profitTrend({ bills: [gst], cash, month: '2026-12', n: 1 })[0].profit).toBe(60000);
    });
    it('a bill without GST is as before, also when an amount was left in it', () => {
        const x = moneyFor({ bills: [B('p', S({ gstEnabled: false, gstAmount: 9000 }))], cash, month: '2026-12' });
        expect(x).toMatchObject({ gst: 0, profit: 20000 });
        expect(profitSum(x)).toBe('Billed ₹60,000 − Spent ₹40,000');
    });
});

describe('compressor colours', () => {
    it('six colours, each its own picture; yellow when none', () => {
        expect(COMP_COLOR_LIST.map(([k]) => k).sort()).toEqual(Object.keys(COMP_COLORS).sort());
        const pics = COMP_COLOR_LIST.map(([k]) => svg3d('compressor', 30, k).replace(/i3d\d+/g, 'i'));
        expect(new Set(pics).size).toBe(6);
        for (const p of pics) expect(p).not.toMatch(/undefined|\$\{/);
        expect(svg3d('compressor', 30).replace(/i3d\d+/g, 'i')).toBe(pics[0]);
        for (const c of [undefined, null, {}, { color: 'pink' }]) expect(compColor(c)).toBe('yellow');
    });
    it('stays with the compressor when something else is changed; other vehicles get none', () => {
        const a = makeVehicle({ rigId: 'r1', type: 'compressor', color: 'white' }).vehicle;
        expect(a.color).toBe('white');
        expect(makeVehicle({ name: 'ELGi' }, { existing: a }).vehicle.color).toBe('white');
        expect('color' in makeVehicle({ color: 'yellow' }, { existing: a }).vehicle).toBe(false);
        expect('color' in makeVehicle({ rigId: 'r1', type: 'support', color: 'blue' }).vehicle).toBe(false);
    });
});

describe('my mobile number', () => {
    it('takes the ways people type it, refuses the rest with a reason', () => {
        for (const t of ['98427 12345', '+91 98427 12345', '919842712345', '09842712345']) expect(checkMyPhone(t)).toEqual({ phone: '+919842712345' });
        for (const t of ['', '98427 123', '12345 67890', '98427 123456']) expect(checkMyPhone(t).error).toMatch(/10-digit/);
        expect(showMobile('+919842712345')).toBe('98427 12345');
        expect(showMobile('+9779812345678')).toBe('+977 9812345678');
    });
});
