import { describe, it, expect } from 'vitest';
import { PhoneMixin } from '../src/features/customers/PhoneMixin.js';
import { pastedNumber } from '../src/ui/phonePaste.js';

const app = Object.assign(new PhoneMixin(), { defaultCountryCode: '+91' });
const got = (text, code = '+91', o) => pastedNumber(text, (r, c) => app.parsePhoneWithCountryCode(r, c), code, o);

describe('a copied number keeps only the part after the country code (owner, 24 Dec 2026)', () => {
    it('every way +91 is written gives the 10 digits', () => {
        for (const t of ['+91 98765 43210', '+919876543210', '+91-98765-43210', '91 98765 43210', '919876543210', '0091 98765 43210', '+91 098765 43210', '091 98765 43210', '098765 43210', '98765 43210',
            '9876543210', '\u202a+91 98765 43210\u202c', '+91\u00a098765\u00a043210', '(+91) 98765-43210', 'Murugan: +91 98765 43210', 'tel:+919876543210', ' +91 98765 43210\n']) expect(got(t), t).toBe('9876543210');
    });
    it('a number that itself starts with 91 is not cut', () => {
        for (const t of ['9198765432', '+91 91987 65432', '919198765432']) expect(got(t), t).toBe('9198765432');
    });
    it('another country keeps its code, so the box can change its country', () => {
        expect(got('+971 50 123 4567')).toBe('+971 501234567');
        expect(got('+971 50 123 4567', '+971')).toBe('501234567');
        expect(got('+91 98765 43210', '+971')).toBe('+91 9876543210');
    });
    it('not one whole number: the phone pastes as always', () => {
        for (const t of ['', null, '98765', '+91 98765', 'hello', 'Bill 101', '1234567890123456', '101 98765 43210']) expect(got(t), String(t)).toBeNull();
    });
    it('two numbers: the first one', () => expect(got('+91 98765 43210, +91 94431 50290')).toBe('9876543210'));
    it('company boxes take landlines too: with the 0', () => {
        expect(got('+91 4286 220011', '+91', { std: true })).toBe('04286220011');
        expect(got('04286 220011', '+91', { std: true })).toBeNull();
        expect(got('+91 98765 43210', '+91', { std: true })).toBe('9876543210');
    });
});
