// Rigs & vehicles + UPI QR (owner, 22 Dec 2026).
import { describe, it, expect, beforeEach } from 'vitest';
import { setAccessFromServer, applyRig, getAccess, getCurrentRig, visibleRigs, clearAccess } from '../src/cloud/access.js';
import { showWords } from '../src/features/team/rigActions.js';
import { newRigPlanLine } from '../src/features/team/addRig.js';
import { upiKind, upiQrText } from '../src/features/settings/upiQr.js';
import { moveValue, readAssets } from '../src/features/units/assetUI.js';
import { storage, STORAGE_KEYS } from '../src/data/storage.js';

function installStorage() {
    const data = new Map();
    globalThis.window = { localStorage: { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k) } };
}

const NOW_EA = Date.parse('2026-12-22T10:00:00+05:30');
const NOW_AFTER = Date.parse('2027-05-01T10:00:00+05:30');
const rig = (id, extra = {}) => ({ id, name: `Rig ${id}`, bill_prefix: `R${id}`, active: true, archived: false, is_default: id === '1', trial_ends_at: '2027-03-31T18:29:59Z', paid_until: null, ...extra });
const server = (rigs) => setAccessFromServer({ company_id: 'c', company_name: 'Co', role: 'owner', rigs }, 'u', 'Mani');

describe('rigs: rename, hide, show again', () => {
    beforeEach(() => { clearAccess(); });
    it('a saved rig is on screen at once and keeps is_default', () => {
        server([rig('1'), rig('2')]);
        applyRig({ id: '1', name: 'TN 45 AB 1234', bill_prefix: 'R1', active: true, archived: false });
        expect(getAccess().rigs[0]).toMatchObject({ name: 'TN 45 AB 1234', is_default: true });
        applyRig(rig('3', { is_default: undefined }));
        expect(visibleRigs()).toHaveLength(3);
    });
    it('hiding the rig in use moves new bills to the next rig, here and after a sync', () => {
        server([rig('1'), rig('2')]);
        expect(getCurrentRig().id).toBe('1');
        applyRig({ ...rig('1'), archived: true, active: false });
        expect(getCurrentRig().id).toBe('2');
        clearAccess();
        server([rig('1'), rig('2')]);
        server([rig('1', { archived: true, active: false }), rig('2')]);
        expect(getCurrentRig().id).toBe('2');
    });
    it('a person whose only rig is hidden keeps it (and cannot bill)', () => {
        server([rig('1')]);
        server([rig('1', { archived: true, active: false })]);
        expect(getCurrentRig().id).toBe('1');
    });
    it('a rig comes back: what happens to the days', () => {
        const [a, b, c] = ['Rig 1', 'Rig 2', 'Rig 3'].map((name, i) => ({ id: String(i), name, active: true, trial_ends_at: '2027-06-30T12:00:00Z' }));
        const never = 'Hiding or showing a rig never adds days. Only a payment, a coupon or a friend does.';
        const free = { events: [{ kind: 'coupon' }, { kind: 'friend' }], moves: [] };
        expect(showWords(b, [a], free)).toBe(`Rig 1 stays till 30 Jun 2027. ${never}`);
        expect(showWords(b, [a, c], free)).toBe(`The dates of your other rigs do not change. ${never}`);
        expect(showWords(b, [a], { events: [{ kind: 'payment' }], moves: [{ kind: 'moved', from: 'Rig 2', to: 'Rig 1', days: 40 }] })).toBe(`Paid days of Rig 2 that are not used yet come back to it. ${never}`);
        for (const r of [null, { events: [{ kind: 'payment' }], moves: [] }]) expect(showWords(b, [a], r)).toBe(never); // not sure: nothing is promised
    });
    it('a new rig says: extra charge later, free now', () => {
        expect(newRigPlanLine(NOW_EA)).toMatch(/own plan\. Each rig will have an extra charge later\. Now it is free, till 31 March 2027/);
        expect(newRigPlanLine(NOW_AFTER)).toBe('It gets its own bill numbers and its own plan, which starts when you pay for it.');
    });
});

describe('a vehicle moved to another rig takes its price along', () => {
    it('moves only that price; the loan stays', () => {
        installStorage();
        storage.setList(STORAGE_KEYS.assets, [{ id: 'asset_1', rigId: '1', values: { a: { price: 100 }, b: { price: 200 } }, loan: { amount: 5 } }]);
        moveValue(null, 'b', '1', '2');
        const by = Object.fromEntries(readAssets().map((x) => [x.rigId, x]));
        expect(by['1'].values).toEqual({ a: { price: 100 } });
        expect(by['1'].loan).toEqual({ amount: 5 });
        expect(by['2'].values).toEqual({ b: { price: 200 } });
        moveValue(null, 'zz', '1', '2');
        expect(readAssets()).toHaveLength(2);
    });
});

describe('UPI QR', () => {
    it('knows a UPI ID from a mobile number', () => {
        for (const v of ['9876543210@ybl', 'name@okaxis', 'sri.murugan-1@okhdfcbank', 'Q123456@paytm']) expect(upiKind(v), v).toBe('ok');
        for (const v of ['9876543210', '+91 98765 43210', '98765-43210']) expect(upiKind(v), v).toBe('phone');
        for (const v of ['name', 'name@', '@ybl', 'a b@ybl', 'x@y.com']) expect(upiKind(v), v).toBe('bad');
        expect(upiKind('  ')).toBe('empty');
    });
    it('QR text; none for a number', () => {
        expect(upiQrText({ upiId: ' 9876543210@ybl ', companyName: 'Sri Murugan & Co' })).toBe('upi://pay?pa=9876543210@ybl&pn=Sri%20Murugan%20%26%20Co&cu=INR');
        expect(upiQrText({ upiId: '9876543210' })).toBe('');
    });
});
