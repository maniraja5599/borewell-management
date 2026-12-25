// Find (owner, 25 Dec 2026): the exact match first, category by category.
import { describe, it, expect } from 'vitest';
import { hits, ready, score, search } from '../src/features/find/findMath.js';

const bill = (no, name, phone, total, day, place = '') => ready({ kind: 'bill', id: no, title: `#${no} · ${name}`, words: [name, place], nos: [no], phones: [phone], sums: [total], day });
const cust = (name, phone, village = '') => ready({ kind: 'customer', id: name, title: name, words: [village], phones: [phone] });
const items = [bill('AB-168', 'Ravi', '+91 98765 43210', 61000, '2026-12-20', 'Rasipuram'), bill('AB-16', 'Selvi', '9000000002', 38500, '2026-10-04'), bill('AB-1680', 'Murugan', '9000000003', 5000, '2026-12-22'),
    cust('Ravi', '9876543210', 'Paramathi'), cust('Ravichandran', '9000000004'), ready({ kind: 'staff', id: 's', title: 'Ravi Kumar', nos: ['DR-001'], phones: ['9000000005'] }), cust('முருகன்', '9000000006')];
const ids = (q) => search(items, q, ['bill', 'customer', 'staff']).map((g) => `${g.kind}:${g.items.map((i) => i.id).join(',')}`);

describe('Find', () => {
    it('a bill number: exact first, then the ones that start with it', () => {
        expect(ids('168')).toEqual(['bill:AB-168,AB-1680']);
        expect(ids('ab-168')[0]).toBe('bill:AB-168,AB-1680');
        expect(ids('AB 168')[0]).toBe('bill:AB-168,AB-1680');
        expect(ids('ab')).toEqual(['bill:AB-1680,AB-168,AB-16']); // all the same: newest first
    });
    it('a name: the whole name before names that begin with it; every kind has its own group', () => {
        expect(ids('ravi')).toEqual(['bill:AB-168', 'customer:Ravi,Ravichandran', 'staff:s']);
        expect(ids('kumar')).toEqual(['staff:s']);
        expect(ids('முரு')).toEqual(['customer:முருகன்']);
    });
    it('the kind with the exact match comes first', () => {
        const l = [bill('A-1', 'Kumaran', '', 100, ''), ready({ kind: 'staff', id: 's', title: 'Kumar' })];
        expect(search(l, 'kumar', ['bill', 'staff']).map((g) => g.kind)).toEqual(['staff', 'bill']);
    });
    it('mobile numbers with a space, a code, the last digits; an amount', () => {
        expect(ids('98765 43210')).toEqual(['bill:AB-168', 'customer:Ravi']);
        expect(ids('+91 98765 43210')).toEqual(['bill:AB-168', 'customer:Ravi']);
        expect(ids('3210')).toEqual(['bill:AB-168', 'customer:Ravi']);
        expect(ids('61000')).toEqual(['bill:AB-168']);
    });
    it('two words from two places', () => {
        expect(ids('ravi rasi')).toEqual(['bill:AB-168']);
        expect(ids('ravi zzz')).toEqual([]);
        expect(score(items[0], '   ')).toBe(0);
    });
    it('the letters that match are marked', () => {
        expect(hits('#AB-168 · Ravi', 'ravi')).toEqual([{ t: '#AB-168 · ', hit: false }, { t: 'Ravi', hit: true }]);
        expect(hits('Ravi Kumar', 'k')).toEqual([{ t: 'Ravi ', hit: false }, { t: 'K', hit: true }, { t: 'umar', hit: false }]);
        expect(hits('Ravi', '')).toEqual([{ t: 'Ravi', hit: false }]);
        expect(hits('a.b', '.')).toEqual([{ t: 'a.b', hit: false }]);
    });
    it('30,000 things are searched while typing', () => {
        const many = Array.from({ length: 30000 }, (_, i) => bill(`AB-${i}`, `Customer ${i}`, String(9000000000 + i), i * 100, '2026-12-01'));
        const t = performance.now(); const r = search(many, 'customer 29', ['bill']);
        expect(r[0].items[0].id).toBe('AB-29'); expect(performance.now() - t).toBeLessThan(900);
    });
});
