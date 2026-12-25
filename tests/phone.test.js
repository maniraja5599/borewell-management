import { describe, it, expect } from 'vitest';
import { cleanMobile, dialMobile, indianMobile, mobileHelp, showMobile, waMobile } from '../src/core/phone.js';
import { makeDealer } from '../src/features/dealers/dealerMath.js';
import { makeHireRig } from '../src/features/hire/hireMath.js';
import { makeWorker } from '../src/features/workers/workersMath.js';

describe('staff and worker mobile numbers', () => {
    it('10 digits starting 6-9; +91 / 91 / 0 in front is fine', () => {
        for (const ok of ['9842712345', '98427 12345', '+91 98427 12345', '919842712345', '09842712345', '6000000000']) expect(indianMobile(ok), ok).toBe(ok.replace(/\D/g, '').slice(-10));
    });
    it('refuses junk that used to pass (any 10 digits, extra digits cut off)', () => {
        for (const bad of ['0000000000', '1234567890', '5842712345', '98427123', '98427123456789', '', 'abc', '919842712']) expect(indianMobile(bad), bad).toBe('');
    });
    it('workers: a wrong number is refused with a clear message; empty is refused for a new person (owner 20 Dec 2026)', () => {
        expect(makeWorker({ name: 'A', phone: '1234567890' }).error).toMatch(/6, 7, 8 or 9/);
        expect(makeWorker({ name: 'A', phone: '' }).worker).toMatchObject({ name: 'A', phone: '' }); // some labour have no phone (23 Dec 2026)
        expect(makeWorker({ name: 'A', phone: '+91 98427 12345' }).worker.phone).toBe('9842712345');
    });
});

describe('a country code in front of every number (owner 25 Dec 2026)', () => {
    it('India stays 10 digits, as saved until now; another country keeps its code', () => {
        for (const t of ['98427 12345', '+91 98427 12345', '0091 98427 12345', '919842712345', '098427 12345', '+91 098427 12345']) expect(cleanMobile(t), t).toBe('9842712345');
        for (const t of ['+971 50 123 4567', '00971501234567', '971501234567', '+971 0501234567']) expect(cleanMobile(t), t).toBe('+971501234567');
        expect(cleanMobile('91234567', '+65')).toBe('+6591234567');
        expect(cleanMobile('+971501234567')).toBe('+971501234567'); // saved before: the same again
    });
    it('a wrong number is refused, never cut', () => {
        for (const t of ['', '12345', '+91 12345 67890', '98427123456', '+971 50', '+971 5012345678', '+999 123']) expect(cleanMobile(t), t).toBe('');
        expect(mobileHelp('12345')).toMatch(/10-digit/);
        expect(mobileHelp('+971 50')).toBe('Enter 9 digits for UAE (+971).');
    });
    it('calls, WhatsApp and the text on the screen', () => {
        expect([dialMobile('9842712345'), waMobile('9842712345'), showMobile('9842712345')]).toEqual(['+919842712345', '919842712345', '98427 12345']);
        expect([dialMobile('+971501234567'), waMobile('+971501234567'), showMobile('+971501234567')]).toEqual(['+971501234567', '971501234567', '+971 501234567']);
        expect([dialMobile(''), waMobile(undefined), showMobile(null)]).toEqual(['', '', '']);
    });
    it('staff, dealers and hired rigs take a number of another country', () => {
        expect(makeWorker({ name: 'A', phone: '+94 712345678', refPhone: '+91 98427 12345' }).worker).toMatchObject({ phone: '+94712345678', refPhone: '9842712345' });
        expect(makeDealer({ name: 'Shop', phone: '+971 501234567' }).dealer.phone).toBe('+971501234567');
        expect(makeDealer({ name: 'Shop', phone: '+971 50' }).error).toMatch(/UAE/);
        expect(makeHireRig({ name: 'Rig', phone: '+65 91234567', rates: { kind: 'flat', perFt: 90 } }).rig.phone).toBe('+6591234567');
    });
});

import { isLocalTestHost } from '../src/features/account/signInGate.js';
describe('?test=1 sign-in skip is only for local testing', () => {
    it('home-network and localhost addresses only — never drillrig.in', () => {
        for (const ok of ['localhost', '127.0.0.1', '192.168.1.50', '10.0.0.7', '172.16.4.2']) expect(isLocalTestHost(ok), ok).toBe(true);
        for (const no of ['drillrig.in', 'www.drillrig.in', 'maniraja5599.github.io', '192.168.1.50.evil.com', '172.32.0.1', '8.8.8.8', '']) expect(isLocalTestHost(no), no).toBe(false);
    });
});

import { badPhonesInList } from '../src/core/phone.js';
describe('company phone numbers (mobile or landline)', () => {
    it('mobiles and landlines with STD code are fine, junk is listed', () => {
        expect(badPhonesInList('+91 98427 12345, 04286 220011')).toEqual([]);
        expect(badPhonesInList('9842712345 / 9443150290')).toEqual([]);
        expect(badPhonesInList('+91 4286 220011')).toEqual([]);
        expect(badPhonesInList('')).toEqual([]);
        expect(badPhonesInList('98427 1234, 9443150290')).toEqual(['98427 1234']);
        expect(badPhonesInList('12345 67890')).toEqual(['12345 67890']);
        expect(badPhonesInList('12345', '+971')).toEqual([]); // other countries are not checked
    });
});
