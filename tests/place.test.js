import { describe, it, expect } from 'vitest';
import {
    searchStates, searchDistricts, stateName, districtName, gstCodeOf, stateOfGstCode, districtsOf,
    checkGstin, gstinCheckChar, normalizeGstin, siteText, addressText, placeLine, billPlaceFields,
    loadLastPlace, saveLastPlace
} from '../src/features/customers/place.js';
import { INDIA_STATES } from '../src/data/indiaPlaces.js';

const memStore = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };

describe('India states and districts list', () => {
    it('has 36 states and union territories, each with a GST code and districts', () => {
        expect(INDIA_STATES).toHaveLength(36);
        const codes = INDIA_STATES.map(([, c]) => c);
        expect(new Set(codes).size).toBe(36);
        INDIA_STATES.forEach(([n, c, ds]) => { expect(n).toBeTruthy(); expect(c).toMatch(/^\d\d$/); expect(ds.length).toBeGreaterThan(0); });
    });
    it('Tamil Nadu is 33 with its 38 districts, new ones included', () => {
        expect(gstCodeOf('tamil nadu')).toBe('33');
        const tn = districtsOf('Tamil Nadu');
        expect(tn).toHaveLength(38);
        ['Namakkal', 'Chengalpattu', 'Kallakurichi', 'Mayiladuthurai', 'Ranipet', 'Tenkasi', 'Tirupathur'].forEach((d) => expect(tn).toContain(d));
    });
    it('GST codes to states, old codes too', () => {
        expect(stateOfGstCode('29')).toBe('Karnataka');
        expect(stateOfGstCode('37')).toBe('Andhra Pradesh');
        expect(stateOfGstCode('28')).toBe('Andhra Pradesh');
        expect(stateOfGstCode('99')).toBe('');
    });
});

describe('state and district search (2-3 letters)', () => {
    it('finds states from a few letters or a GST code', () => {
        expect(searchStates('tam')).toEqual(['Tamil Nadu']);
        expect(searchStates('kar')).toEqual(['Karnataka']);
        expect(searchStates('ker')).toEqual(['Kerala']);
        expect(searchStates('33')).toEqual(['Tamil Nadu']);
        expect(searchStates('')).toEqual([]);
        expect(searchStates('an').slice(0, 2)).toEqual(['Andaman and Nicobar Islands', 'Andhra Pradesh']);
    });
    it('districts come from the picked state only', () => {
        expect(searchDistricts('Tamil Nadu', 'nam')).toEqual(['Namakkal']);
        expect(searchDistricts('Tamil Nadu', 'tiru')).toContain('Tiruppur');
        expect(searchDistricts('Kerala', 'nam')).toEqual([]);
        expect(searchDistricts('', 'nam')).toEqual([]);
    });
    it('3 letters inside a word do not match; 4 do', () => {
        expect(searchDistricts('Tamil Nadu', 'nam')).not.toContain('Tiruvannamalai');
        expect(searchDistricts('Tamil Nadu', 'nama')).toContain('Tiruvannamalai');
    });
    it('names are fixed to the list spelling; an unknown district is kept as typed', () => {
        expect(stateName(' tamil  nadu ')).toBe('Tamil Nadu');
        expect(stateName('TN')).toBe('');
        expect(districtName('Tamil Nadu', 'namakkal')).toBe('Namakkal');
        expect(districtName('Tamil Nadu', 'New Place')).toBe('New Place');
    });
});

describe('GSTIN check (no internet)', () => {
    it('accepts real GSTINs and tells the state', () => {
        const r = checkGstin('27aapfu0939f1zv');
        expect(r.ok).toBe(true);
        expect(r.value).toBe('27AAPFU0939F1ZV');
        expect(r.msg).toBe('Looks right · Maharashtra (27)');
        expect(checkGstin('29AAGCB7383J1Z4').ok).toBe(true);
    });
    it('the check letter catches one wrong letter', () => {
        expect(gstinCheckChar('27AAPFU0939F1Z')).toBe('V');
        const r = checkGstin('27AAPFU0939F1ZW');
        expect(r.ok).toBe(false);
        expect(r.msg).toMatch(/One letter looks wrong/);
    });
    it('short, wrong state code, wrong shape', () => {
        expect(checkGstin('33AAKPM4321Q1').msg).toBe('GSTIN has 15 letters · you typed 13. Example: 33ABCDE1234F1Z7');
        expect(checkGstin('99AAPFU0939F1ZV').msg).toMatch(/state code/);
        expect(checkGstin('27AAPF00939F1ZV').msg).toMatch(/does not look like a GSTIN/);
        expect(checkGstin(' ').empty).toBe(true);
        expect(checkGstin('33ABCDE1234F1Z7').ok).toBe(true); // the example in the hint is a right one
    });
    it('normalize: upper case, no spaces or dashes', () => {
        expect(normalizeGstin('27 aapfu-0939f1zv')).toBe('27AAPFU0939F1ZV');
    });
});

describe('on the bill', () => {
    it('site line with district and state, no repeats', () => {
        expect(siteText('Pallipalayam', 'Namakkal', 'Tamil Nadu')).toBe('Pallipalayam, Namakkal Dt, Tamil Nadu');
        expect(siteText('Namakkal', 'namakkal', 'Tamil Nadu')).toBe('Namakkal, Tamil Nadu');
        expect(siteText('Rasipuram', '', '')).toBe('Rasipuram');
        expect(siteText('Pallipalayam', 'Namakkal', 'Tamil Nadu', { keepWhole: true })).toBe('Pallipalayam, Namakkal\u00a0Dt, Tamil\u00a0Nadu');
    });
    it('address with pincode; place line', () => {
        expect(addressText('3/45, Kongu Nagar', '637303')).toBe('3/45, Kongu Nagar · 637303');
        expect(addressText('', '')).toBe('');
        expect(placeLine('Namakkal', 'Tamil Nadu')).toBe('Namakkal, Tamil Nadu');
    });
    it('a saved bill gets only the filled fields (old customers add nothing)', () => {
        expect(billPlaceFields({ village: 'X' })).toEqual({});
        expect(billPlaceFields({ address: 'Door 3', pincode: '637001', district: 'Namakkal', state: 'Tamil Nadu' }))
            .toEqual({ custAddress: 'Door 3 · 637001', custDistrict: 'Namakkal', custState: 'Tamil Nadu' });
        expect(billPlaceFields(null)).toEqual({});
    });
});

describe('last state and district', () => {
    it('remembers a real state only', () => {
        const s = memStore();
        expect(loadLastPlace(s)).toBe(null);
        saveLastPlace('TN', 'X', s);
        expect(loadLastPlace(s)).toBe(null);
        saveLastPlace('tamil nadu', ' Namakkal ', s);
        expect(loadLastPlace(s)).toEqual({ state: 'Tamil Nadu', district: 'Namakkal' });
    });
});
