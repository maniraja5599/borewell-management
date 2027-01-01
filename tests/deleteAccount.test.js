import { describe, it, expect, vi, afterEach } from 'vitest';
const srv = vi.hoisted(() => ({ rpc: null }));
vi.mock('../src/cloud/auth.js', async (real) => ({ ...(await real()), getSupabase: async () => ({ rpc: srv.rpc }) }));
import { askClosing, tellGone, whatGoes, lastDay } from '../src/features/account/deleteAccount.js';
import { inGroups } from '../src/features/settings/menuGroups.js';

describe('Delete my account: the words', () => {
    it('an owner sees the business with its bills, and the team', () => {
        const l = whatGoes({ businesses: [{ name: 'Sri Murugan Borewells', bills: 1234, people: 2 }, { name: 'Two', bills: 1, people: 1 }] });
        expect(l[0]).toBe('Sri Murugan Borewells: 1,234 bills, customers, payments, staff, stock and settings');
        expect(l[1]).toMatch(/^Two: 1 bill,/);
        expect(l[2]).toBe('3 people in your team can no longer open it');
    });
    it('staff without a business: only the sign-in and the number', () => {
        expect(whatGoes({ businesses: [] })).toEqual(['Your sign-in and your mobile number']);
        expect(whatGoes(null)).toHaveLength(1);
    });
    it('the day is the day in India', () => expect(lastDay('2027-01-30T19:00:00Z')).toBe('31 January 2027'));
    it('App lock stands with My business', () => expect(inGroups([{ title: 'App lock' }])).toEqual([{ name: 'My business', pages: [{ title: 'App lock' }] }]));
});

describe('after a sign-in: is this account waiting to be deleted?', () => {
    const box = new Map();
    const store = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v), removeItem: (k) => box.delete(k) };
    afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); box.clear(); });
    it('no: go on, and not asked again', async () => {
        vi.stubGlobal('localStorage', store); box.set('drillrig_ask_closing', '1'); srv.rpc = async () => ({ data: { due: null } });
        expect(await askClosing()).toBe('ok'); expect(box.has('drillrig_ask_closing')).toBe(false);
    });
    it('a slow or missing signal never holds the bills back; it asks at the next opening', async () => {
        vi.stubGlobal('localStorage', store); vi.useFakeTimers(); box.set('drillrig_ask_closing', '1'); srv.rpc = () => new Promise(() => {});
        const p = askClosing(); await vi.advanceTimersByTimeAsync(6100);
        expect(await p).toBe('ok'); expect(box.has('drillrig_ask_closing')).toBe(true);
    });
});

describe('after the last day: is it really gone? (SQL 0098)', () => {
    it('asks only after the day, says nothing while it is not done, and forgets old receipts', async () => {
        const box = new Map([['drillrig_account_gone', JSON.stringify({ word: 'a'.repeat(48), due: '2027-01-31T10:00:00Z' })]]);
        vi.stubGlobal('localStorage', { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v), removeItem: (k) => box.delete(k) });
        let asked = 0; srv.rpc = async (n, a) => { asked += 1; expect([n, a]).toEqual(['drillrig_account_gone', { p_receipt: 'a'.repeat(48) }]); return { data: false }; };
        expect(await tellGone(Date.parse('2027-01-20T00:00:00Z'))).toBe(false); expect(asked).toBe(0);
        expect(await tellGone(Date.parse('2027-02-01T00:00:00Z'))).toBe(false); expect(asked).toBe(1); expect(box.size).toBe(1);
        expect(await tellGone(Date.parse('2027-04-15T00:00:00Z'))).toBe(false); expect(asked).toBe(1); expect(box.size).toBe(0);
        vi.unstubAllGlobals();
    });
});
