import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import shop from '../src/features/account/sampleShop.json';

vi.mock('../src/cloud/sync.js', () => ({ clearPhoneAndReload: async (done) => done() }));

const fakeStorage = () => {
    const m = new Map();
    return { get length() { return m.size; }, key: (i) => [...m.keys()][i], getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); }, all: () => Object.fromEntries(m) };
};
let s; let ls;
beforeEach(async () => {
    vi.resetModules();
    ls = fakeStorage();
    vi.stubGlobal('localStorage', ls);
    vi.stubGlobal('window', { localStorage: ls });
    vi.stubGlobal('Capacitor', { getPlatform: () => 'ios' });
    s = await import('../src/features/account/sampleShop.js');
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('sample business (iPhone app)', () => {
    it('moves every date, also over a month and a year, and leaves other numbers alone', () => {
        const t = s.toToday('{"a":"2027-01-22","b":"2026-12-30T10:00:00Z","c":"SM-2027-118"}', '2027-01-22', new Date(2027, 2, 1));
        expect(t).toBe('{"a":"2027-03-01","b":"2027-02-06T10:00:00Z","c":"SM-2027-118"}');
    });
    it('opens with the last day today, and leaving puts the phone back as it was', async () => {
        ls.setItem('own', 'kept'); ls.setItem('borebill_brand', '{"companyName":"Mine"}');
        const before = ls.all(); const reload = vi.fn();
        expect(s.sampleOn()).toBe(false);
        expect(await s.openSample(reload)).toBe(true);
        expect(s.sampleOn()).toBe(true);
        expect(reload).toHaveBeenCalledTimes(1);
        const bills = JSON.parse(ls.getItem('borebill_history'));
        expect(bills).toHaveLength(shop.lists.borebill_history.length);
        expect(bills.every((b) => b.snapshot.rates !== 1)).toBe(true);
        const d = new Date(); const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        expect(JSON.parse(ls.getItem('borebill_attendance')).some((a) => a.date === today)).toBe(true);
        ls.setItem('made_in_the_sample', '1');
        await s.leaveSample(reload);
        expect(ls.all()).toEqual(before);
        expect(s.sampleOn()).toBe(false);
    });
    it('never over real work: one customer is enough to keep the phone as it is', async () => {
        ls.setItem('borebill_customers', '[{"id":"c1"}]');
        const before = ls.all();
        expect(await s.openSample(() => {})).toBe(false);
        expect(ls.all()).toEqual(before);
    });
    it('a sign-in that came meanwhile stays', async () => {
        await s.openSample(() => {});
        ls.setItem('drillrig_auth', 'x');
        await s.leaveSample(() => {});
        expect(ls.all()).toEqual({ drillrig_auth: 'x' });
    });
    it('is nothing in a browser', () => {
        vi.stubGlobal('Capacitor', undefined);
        ls.setItem('drillrig_sample_shop', '{}');
        expect(s.sampleOn()).toBe(false);
    });
    it('has no real-looking phone number, mail or UPI ID in it', () => {
        const text = JSON.stringify(shop);
        expect(text).not.toMatch(/@(gmail|ok|ybl|axl|paytm)/i);
        expect((text.match(/"\d{10}"/g) || []).filter((n) => !/^"(0+|9000000\d{3}|98765\d{5})"$/.test(n))).toEqual([]);
    });
});
