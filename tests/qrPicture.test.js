// UPI ID from a QR picture, only a number typed, and the feet per hour colour (owner, 25 Dec 2026).
import { describe, it, expect } from 'vitest';
import { upiFromQr } from '../src/features/settings/qrPicture.js';
import { phonePeId } from '../src/features/settings/upiQr.js';
import { upiFixDue } from '../src/features/settings/upiFixCard.js';
import { speedTone } from '../src/features/work/workMath.js';

const tlv = (t, v) => t + String(v.length).padStart(2, '0') + v;
describe('what a QR says', () => {
    it('GPay, PhonePe, Paytm: only the ID and the name are taken', () => {
        expect(upiFromQr('upi://pay?pa=9876543210@ybl&pn=S%20Kumar&mc=0000&mode=02&purpose=00')).toEqual({ upiId: '9876543210@ybl', upiName: 'S Kumar' });
        expect(upiFromQr('upi://pay?pn=S+Kumar+Bores&pa=skumar%40okaxis&aid=uGICAgID&am=500')).toEqual({ upiId: 'skumar@okaxis', upiName: 'S Kumar Bores' });
        expect(upiFromQr(' UPI://pay/?PA=paytmqr281005@ptys ')).toEqual({ upiId: 'paytmqr281005@ptys', upiName: '' });
        expect(upiFromQr(`upi://pay?pa=a1@ybl&pn=${'x'.repeat(200)}`).upiName).toHaveLength(60);
    });
    it('the shop QR of a bank', () => {
        const s = tlv('00', '01') + tlv('01', '11') + tlv('26', tlv('00', 'A000000524') + tlv('01', 'srimurugan@okhdfcbank')) + tlv('52', '0000') + tlv('53', '356') + tlv('59', 'SRI MURUGAN BORES') + tlv('63', 'ABCD');
        expect(upiFromQr(s)).toEqual({ upiId: 'srimurugan@okhdfcbank', upiName: 'SRI MURUGAN BORES' });
        for (let i = 0; i < s.length; i += 3) expect(() => upiFromQr(s.slice(0, i))).not.toThrow();
    });
    it('anything else is not a UPI QR', () => {
        for (const v of ['', null, 'https://drillrig.in', 'upi://pay?pa=&pn=x', 'upi://pay?pa=9876543210', 'upi://pay?pa=<b>@x', 'upi://mandate?pa=a@ybl', 'WIFI:S:x;;', '%E0%A4%A', 'upi://pay?pa=%E0%A4%A@ybl', '000201999']) expect(upiFromQr(v), String(v)).toBeNull();
    });
});
describe('only a number typed', () => {
    it('PhonePe ID from an Indian mobile, nothing from anything else', () => {
        for (const v of ['9876543210', '+91 98765 43210', '098765-43210']) expect(phonePeId(v), v).toBe('9876543210@ybl');
        for (const v of ['', '1234567890', '98765', '+971 50 123 4567', 'a@ybl']) expect(phonePeId(v), v).toBe('');
    });
    it('the reminder: owner only, until the QR is there or Later; a new number asks again', () => {
        expect(upiFixDue({ upiId: '9876543210' })).toBe(true);
        for (const b of [null, {}, { upiId: '' }, { upiId: '9876543210@ybl' }]) expect(upiFixDue(b)).toBe(false);
        expect(upiFixDue({ upiId: '9876543210' }, { owner: false })).toBe(false);
        expect(upiFixDue({ upiId: '9876543210' }, { later: '9876543210' })).toBe(false);
        expect(upiFixDue({ upiId: '9000000001' }, { later: '9876543210' })).toBe(true);
    });
});
describe('feet per hour colour', () => {
    it('80 and more green, 60 to 79 orange, under 60 red, nothing to judge = no colour', () => {
        const t = (perHr, hours = 5) => speedTone({ perHr, hours });
        expect([150, 100, 80].map((n) => t(n))).toEqual(['good', 'good', 'good']);
        expect([79, 60].map((n) => t(n))).toEqual(['slow', 'slow']);
        expect([59, 1].map((n) => t(n))).toEqual(['low', 'low']);
        for (const x of [undefined, {}, { hours: 0, perHr: 0 }, { hours: 5, perHr: 0 }, { hours: 30, perHr: 20 }, { hours: null, perHr: null }]) expect(speedTone(x)).toBe('');
    });
});
