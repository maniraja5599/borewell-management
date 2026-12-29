// The pay buttons (src/features/pay/upiApps.js) and the receipt (payments.js), owner 28 Dec 2026.
import { describe, it, expect } from 'vitest';
import { UPI_APPS, appLink, missingApp, missingText, phoneKind } from '../src/features/pay/upiApps.js';
import { offText, receiptNo, receiptRows } from '../src/features/pay/payments.js';

const app = (key) => UPI_APPS.find((x) => x.key === key);
describe('pay with PhonePe, Google Pay, Paytm or another app', () => {
    it('Android: the app by its name, with the exact amount, and the way back when it is missing', () => {
        const u = appLink(app('phonepe'), 1248.63, 'android', 'https://drillrig.in/');
        expect(u).toMatch(/^intent:\/\/pay\?pa=[^#]+am=1248\.63[^#]*#Intent;scheme=upi;package=com\.phonepe\.app;S\.browser_fallback_url=https%3A%2F%2Fdrillrig\.in%2F%23noapp%3Dphonepe;end$/);
    });
    it('iPhone: the address of the app; the others and a computer: upi://', () => {
        expect(UPI_APPS.map((x) => appLink(x, 10, 'ios', '').split('?')[0])).toEqual(['phonepe://pay', 'gpay://upi/pay', 'paytmmp://pay', 'upi://pay']);
        expect(appLink(app('other'), 10, 'android', '')).toMatch(/^upi:\/\/pay\?/); expect(appLink(app('paytm'), 10, '', '')).toMatch(/^upi:/);
    });
    it('which phone', () => {
        expect(phoneKind({ userAgent: 'Mozilla/5.0 (Linux; Android 15; K)' })).toBe('android'); expect(phoneKind({ userAgent: 'iPhone; CPU iPhone OS 26' })).toBe('ios');
        expect(phoneKind({ userAgent: 'Macintosh', maxTouchPoints: 5 })).toBe('ios'); expect(phoneKind({ userAgent: 'Macintosh', maxTouchPoints: 0 })).toBe(''); expect(phoneKind({ userAgent: 'Windows NT 10.0' })).toBe('');
    });
    it('only our own keys are read from the address', () => {
        expect(missingApp('#noapp=paytm')).toBe('paytm'); for (const h of ['', '#noapp=evil', '#x', '#noapp=paytm&x=1']) expect(missingApp(h)).toBe('');
        expect(missingText('gpay')).toBe('Google Pay is not on this phone. Choose another app or the QR code.');
    });
});
describe('a receipt', () => {
    it('a payment from before has no "paid till": nothing is made up', () => {
        const old = { id: 3, months: 1, amount: 1, utr: '222233334444', status: 'confirmed', created_at: '2026-12-26T10:00:00Z', rigs: 'Rig 1' };
        expect(receiptNo(old)).toBe('DR-00003');
        expect(receiptRows(old, 'Sri Murugan').map((x) => x[0])).toEqual(['Receipt number', 'Date', 'Business', 'Rigs', 'For', 'UPI number']);
    });
    it('a coupon is named with what it gives; an old server sends no code', () => {
        const p = { id: 13, months: 12, amount: 1498, sum: 3998, founding: 2000, balance: 300, coupon: 200, coupon_code: 'RIG10', coupon_kind: 'percent', coupon_value: 10, created_at: '2027-03-20T10:00:00Z' };
        expect(Object.fromEntries(receiptRows(p, 'X'))['Coupon RIG10, 10% off']).toBe('− ₹200');
        expect(offText(p)).toEqual(['Coupon RIG10, 10% off: ₹200', 'From My balance: ₹300']);
        expect(offText({ ...p, coupon_code: undefined, coupon_kind: null, coupon_value: null, balance: 0 })).toEqual(['Coupon: ₹200']);
        expect(offText({ amount: 1 })).toEqual([]);
    });
    it('the price, what came off and the date', () => {
        const rows = Object.fromEntries(receiptRows({ id: 12, months: 12, amount: 1948, sum: 4498, founding: 2250, balance: 300, till: '2028-03-31T18:29:59Z', created_at: '2027-03-20T10:00:00Z' }, 'X'));
        expect(rows).toMatchObject({ Price: '₹4,498', 'First year half price': '− ₹2,250', 'From My balance': '− ₹300', 'Paid till': '31 Mar 2028', For: '1 year' });
    });
});
