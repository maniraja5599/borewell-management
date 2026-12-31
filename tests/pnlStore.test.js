import { describe, it, expect, beforeEach } from 'vitest';
import { STORAGE_KEYS, storage } from '../src/data/storage.js';
import { PNL_ID, bookOf, bookReady, checkOf, readFixes, setFix, setOk } from '../src/features/money/pnlStore.js';
import { monthPnl, pdfOf, sheetsOf } from '../src/features/money/pnlUI.js';
import { makeXlsx } from '../src/features/gst/xlsx.js';
import { describeActivity } from '../src/cloud/activity.js';
import { todayYmd } from '../src/features/workers/workersMath.js';

// a phone's own storage, empty before every test
function installStorage() {
    const data = new Map();
    globalThis.window = {
        localStorage: { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k) },
        dispatchEvent: () => true, addEventListener: () => {}
    };
}
const T = todayYmd();
const bill = (id, ft = 500) => ({ id, billNo: id, billDate: T, createdAt: `${T}T10:00:00Z`, custName: 'Ravi', custLocation: 'Mallur, Salem', snapshot: { docType: 'INVOICE', totalDepth: ft, grandTotal: ft * 120, subtotal: ft * 120 } });
const app = () => ({ history: [bill('A'), bill('B', 700)], _bigListVersion: 1, brand: { companyName: 'X' }, saveToStorage(key, list) { storage.setList(key, list); this._bigListVersion++; return true; } });
const row = (a, id, g) => bookOf(a).lines.get(id).rows.find((r) => r.g === g);

describe('the book of this phone', () => {
    beforeEach(() => { installStorage(); for (const k of ['assets', 'cash', 'tools', 'stock', 'workers', 'attendance']) storage.setList(STORAGE_KEYS[k], []); });
    it('is made once, and again after a change', () => {
        const a = app(); const one = bookOf(a);
        expect(bookOf(a)).toBe(one); expect(bookReady(a)).toBe(true);
        a.history = [...a.history, bill('C')]; expect(bookReady(a)).toBe(false);
        expect(bookOf(a).lines.size).toBe(3);
        a.saveToStorage(STORAGE_KEYS.cash, [{ id: 'd1', type: 'diesel', litres: 100, amount: 9300, date: T, updatedAt: 'x' }]);
        expect(bookReady(a)).toBe(false);
    });
    it('keeps the pencil in the owner-only list, one record per rig, beside the loan of the rig', () => {
        const a = app(); storage.setList(STORAGE_KEYS.assets, [{ id: 'asset_local', rigId: 'local', loan: { emi: 5 } }]);
        const old = row(a, 'A', 'diesel').y;
        expect(setFix(a, a.history[0], 'diesel', 9000)).toBe(true);
        expect(row(a, 'A', 'diesel')).toMatchObject({ y: 9000, src: 'you' });
        expect(setFix(a, a.history[1], 'food', 0)).toBe(true); setOk(a, 'gap:x:2026-12-01');
        const list = storage.getList(STORAGE_KEYS.assets);
        expect(list).toHaveLength(2); expect(list.find((x) => x.id.startsWith(PNL_ID))).toMatchObject({ rigId: 'local', fixes: { A: { diesel: 9000 }, B: { food: 0 } }, ok: { 'gap:x:2026-12-01': 1 } });
        setFix(a, a.history[0], 'diesel', null);
        expect(readFixes().fixes).toEqual({ B: { food: 0 } });
        expect(Math.abs(row(a, 'A', 'diesel').y - old)).toBeLessThan(2);
    });
    it('reads the records of every rig together, not the deleted ones', () => {
        expect(readFixes([{ id: 'pnl_1', fixes: { a: { food: 1 } } }, { id: 'pnl_2', fixes: { b: { food: 2 } }, ok: { q: 1 } }, { id: 'pnl_3', deleted: true, fixes: { c: {} } }, { id: 'asset_1' }, null])).toEqual({ fixes: { a: { food: 1 }, b: { food: 2 } }, ok: { q: 1 } });
    });
    it('too early for the check of itself: says nothing', () => { expect(checkOf(app())).toBeNull(); });
    it('Excel and PDF have every bore and add up', () => {
        const a = app(); const x = monthPnl(a);
        const [m, b] = sheetsOf(x, 'Dec 2026', '');
        const at = m.rows.findIndex((r) => /^(Profit|Loss)$/.test(r[0]));
        expect(Math.abs(m.rows.slice(1, at).filter((r) => r[0] !== 'Bores earned').reduce((t, r) => t + r[1], 0) - m.rows[at][1])).toBeLessThanOrEqual(at);
        expect(b.rows).toHaveLength(3); for (const r of b.rows) expect(r).toHaveLength(b.rows[0].length); expect(b.widths).toHaveLength(b.rows[0].length);
        expect(makeXlsx([m, b]).length).toBeGreaterThan(800);
        const p = pdfOf(a, x, 'Dec 2026', ''); for (const r of [...p.rows, p.foot]) expect(r).toHaveLength(p.cols.length);
        expect(JSON.stringify([m, b, p])).not.toMatch(/NaN|undefined/);
    });
    it('the activity list says what it was', () => {
        expect(describeActivity({ kind: 'asset', action: 'update', record_id: 'pnl_1', actor_is_me: true, summary: {} })).toBe('You changed a cost in Profit & Loss');
    });
});
