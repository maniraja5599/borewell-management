import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { idbBackend } from '../src/data/bigStore.js';

/** A very small IndexedDB: enough for a write, a read, a dropped connection and an upgrade. */
function fakeIndexedDB() {
    const disk = new Map(); // db name → Map(store → Map)
    const later = (fn) => setTimeout(fn, 0);
    const api = {
        opens: 0, disk, conns: [], failWith: null, hang: false,
        dropAll() { for (const c of api.conns) c.lost = true; },
        open(name) {
            api.opens++;
            const r = {};
            if (api.hang) return r;
            later(() => {
                const isNew = !disk.has(name);
                const stores = disk.get(name) || new Map();
                const conn = {
                    lost: false,
                    objectStoreNames: { contains: (n) => stores.has(n) },
                    createObjectStore: (n) => stores.set(n, new Map()),
                    close() { conn.lost = true; },
                    transaction() {
                        if (conn.lost) throw Object.assign(new Error('Connection to Indexed Database server lost'), { name: 'InvalidStateError' });
                        const tx = {
                            objectStore: (n) => ({
                                put: (v, k) => { if (!api.failWith) stores.get(n).set(k, v); },
                                delete: (k) => stores.get(n).delete(k),
                                get: (k) => { const q = {}; later(() => { q.result = stores.get(n).get(k); q.onsuccess(); }); return q; }
                            })
                        };
                        later(() => { if (api.failWith) { tx.error = api.failWith; tx.onerror?.(); } else tx.oncomplete?.(); });
                        return tx;
                    }
                };
                api.conns.push(conn);
                r.result = conn;
                if (isNew) {
                    let aborted = false;
                    r.transaction = { abort: () => { aborted = true; }, objectStore: (n) => ({ put: (v, k) => stores.get(n).set(k, v) }) };
                    r.onupgradeneeded({ oldVersion: 0 });
                    if (aborted) { r.error = new Error('AbortError'); r.onerror(); return; }
                    disk.set(name, stores);
                }
                r.onsuccess();
            });
            return r;
        }
    };
    return api;
}

const one = (k) => ({ puts: [{ k, v: { id: k }, h: 'h' }], dels: [], order: [k] });

describe('the phone drops the storage connection while the app is open', () => {
    let idb;
    let b;
    const saved = () => [...idb.disk.get('t').get('history').keys()];
    beforeEach(async () => {
        idb = fakeIndexedDB();
        vi.stubGlobal('indexedDB', idb);
        b = idbBackend('t', { openMs: 40 });
        await b.open();
        await b.write('history', one('1'));
    });
    afterEach(() => vi.unstubAllGlobals());

    it('connects again and the bill is saved', async () => {
        idb.dropAll();
        await b.write('history', one('2'));
        expect(saved()).toEqual(['1', '2']);
        expect(idb.opens).toBe(2);
        await b.write('history', one('3'));
        expect(idb.opens).toBe(2);
    });

    it('small notes are saved and read again too', async () => {
        await b.putMeta('a', 1);
        idb.dropAll();
        expect(await b.getMeta('a')).toBe(1);
        idb.dropAll();
        await b.putMeta('a', 2);
        expect(await b.getMeta('a')).toBe(2);
    });

    it('a full phone is told at once, without connecting again', async () => {
        idb.failWith = Object.assign(new Error('full'), { name: 'QuotaExceededError' });
        await expect(b.write('history', one('2'))).rejects.toThrow('full');
        expect(idb.opens).toBe(1);
    });

    it('never starts a new empty database in place of the old one', async () => {
        idb.dropAll();
        idb.disk.delete('t');
        await expect(b.write('history', one('2'))).rejects.toThrow('lost');
        expect(idb.disk.has('t')).toBe(false);
    });

    it('the phone removed the database: a new one gets everything the app holds, then the save', async () => {
        b.keepWhole(() => ({ lists: [{ name: 'history', order: ['1'], puts: [{ k: '1', v: { id: '1' }, h: 'h' }] }], meta: [['doc:x', 'marks']] }));
        idb.conns[0].onversionchange({ newVersion: null });
        idb.disk.delete('t');
        await b.write('history', one('2'));
        expect(saved()).toEqual(['1', '2']);
        expect(idb.disk.get('t').get('meta').get('doc:x')).toBe('marks');
    });

    it('not filled = no database at all, and the error says so', async () => {
        b.keepWhole(() => { throw new Error('x'); });
        idb.dropAll();
        idb.disk.delete('t');
        await expect(b.write('history', one('2'))).rejects.toThrow('open again: gone, not filled');
        expect(idb.disk.has('t')).toBe(false);
    });

    it('two saves at once share one new connection', async () => {
        idb.dropAll();
        await Promise.all([b.write('history', one('2')), b.putMeta('a', 1)]);
        expect(idb.opens).toBe(2);
        expect(saved()).toEqual(['1', '2']);
    });

    it('gives the first error when the phone does not answer', async () => {
        idb.dropAll();
        idb.hang = true;
        await expect(b.write('history', one('2'))).rejects.toThrow('lost');
    });

    it('stays closed after another tab upgraded the database', async () => {
        idb.conns[0].onversionchange();
        await expect(b.write('history', one('2'))).rejects.toThrow('lost');
        expect(idb.opens).toBe(1);
    });
});
