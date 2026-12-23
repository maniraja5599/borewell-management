import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// The rigs or the role of this person changed: the phone drops its lists and downloads them again. What was not in
// the cloud yet (saved while the upload was running, or refused because the storage is full) must not go with them.
const calls = [];
let onPush = () => ({ rev: 1, rejected: [] });
let accessRev = 1;
let cloud = [];
vi.mock('../src/cloud/auth.js', () => ({ getSupabase: async () => ({ rpc: async (name, args) => {
    calls.push(name);
    if (name === 'drillrig_my_company') return { data: [{ company_id: 'c1', company_name: 'Test', role: 'owner', access_rev: accessRev, rigs: [{ id: 'r1', name: 'Rig 1', active: true, is_default: true }] }] };
    if (name === 'drillrig_capabilities') return { data: ['rigs', 'stock', 'cash'] };
    if (name === 'drillrig_pull_v2') return { data: { now: new Date().toISOString(), rows: args.p_since > 0 ? [] : cloud } };
    if (name === 'drillrig_push') return { data: await onPush(args.p_rows) };
    return { data: null };
} }) }));

const mem = new Map();
const ls = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), key: (i) => [...mem.keys()][i] ?? null, get length() { return mem.size; }, clear: () => mem.clear() };
const bill = (id) => ({ id, billNo: id, custName: 'Kumar', payments: [], snapshot: { docType: 'INVOICE', grandTotal: 1000 } });

describe('lists downloaded again after the access changed', () => {
    let sync; let storage; let KEYS; let app;
    beforeEach(async () => {
        mem.clear(); calls.length = 0; cloud = []; accessRev = 1; onPush = () => ({ rev: 1, rejected: [] });
        vi.resetModules();
        vi.stubGlobal('localStorage', ls);
        vi.stubGlobal('navigator', { onLine: true });
        const target = { addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; } };
        vi.stubGlobal('window', { ...target, localStorage: ls });
        vi.stubGlobal('document', { ...target, visibilityState: 'visible', documentElement: { classList: { toggle() {}, add() {}, remove() {} }, dataset: {} }, querySelectorAll: () => [], querySelector: () => null, getElementById: () => null });
        ({ storage, STORAGE_KEYS: KEYS } = await import('../src/data/storage.js'));
        sync = await import('../src/cloud/sync.js');
        const noop = () => {};
        app = new Proxy({ history: [], customers: [], brand: {}, state: {}, saveToStorage: (k, v) => { storage.setList(k, v); return true; }, saveCurrentBillToHistory: noop }, { get: (t, k) => (k in t ? t[k] : (typeof k === 'string' && /^(render|apply|sync|calculate|populate|showToast)/.test(k) ? noop : undefined)) });
        const first = [bill('1')];
        storage.setList(KEYS.history, first); app.history = first;
        sync.startSync(app, { id: 'u1', email: 'a@b.c' }, noop, noop);
        await sync.flushSync(app);
        cloud = [{ kind: 'bill', id: '1', data: bill('1'), deleted: false, rev: 5, updated_at: '2026-01-01T00:00:00Z' }];
    });
    afterEach(() => { sync.stopSync(); vi.unstubAllGlobals(); });
    const ids = () => storage.getList(KEYS.history).map((b) => b.id).sort();
    const save = (id) => { const list = [bill(id), ...storage.getList(KEYS.history)]; storage.setList(KEYS.history, list); app.history = list; };

    it('a bill saved while the upload was running stays, and goes up next', async () => {
        save('2');
        const sent = [];
        onPush = async (rows) => {
            sent.push(...rows.filter((r) => r.kind === 'bill').map((r) => r.id));
            for (const r of rows) if (r.id === '2') cloud.push({ ...r, rev: 6, updated_at: '2026-01-01T00:00:00Z' });
            if (!ids().includes('3')) save('3'); // typed just now
            return { rev: 1, rejected: [] };
        };
        accessRev = 2;
        await sync.flushSync(app);
        expect(ids()).toEqual(['1', '2', '3']);
        expect(sent).toContain('3');
        expect(app.history.map((b) => b.id).sort()).toEqual(['1', '2', '3']);
    });
    it('a bill the cloud had no room for stays on the phone', async () => {
        save('2');
        onPush = (rows) => ({ rev: 1, rejected: rows.filter((r) => r.id === '2').map((r) => ({ kind: r.kind, id: r.id, reason: 'quota' })) });
        accessRev = 2;
        await sync.flushSync(app);
        expect(ids()).toEqual(['1', '2']);
    });
    it('what the server does not allow for this person goes, as before', async () => {
        save('2');
        onPush = (rows) => ({ rev: 1, rejected: rows.filter((r) => r.id === '2').map((r) => ({ kind: r.kind, id: r.id, reason: 'not_allowed' })) });
        accessRev = 2;
        await sync.flushSync(app);
        expect(ids()).toEqual(['1']);
    });
});
