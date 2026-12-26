import { describe, it, expect } from 'vitest';
import { collectItems, hourText, CARD_KIND, kindsOf, okSpent, plainRpcError } from '../src/features/reminders/phoneReminders.js';

// A tiny stand-in for document: cards with <strong> title and <small> lines.
const card = (hidden, title, lines) => ({
    hidden,
    textContent: title,
    querySelector: (q) => (q === 'strong' ? { textContent: title } : q === 'small' && lines[0] ? { textContent: lines[0] } : null),
    querySelectorAll: () => lines.map((t) => ({ textContent: t }))
});

describe('1d-2 phone reminders', () => {
    it('shown cards become items for 3 days; hidden cards do not', () => {
        const doc = { getElementById: (id) => ({ paperDueCard: card(false, '1 paper needs attention', ['Insurance · Rig — 2 days left']), stockLowCard: card(true, 'Pipes low', []) }[id] || null) };
        const items = collectItems('2026-12-13', doc);
        const p = items.find((x) => x.kind === 'papers' && x.on === '2026-12-13');
        expect(p).toEqual({ kind: 'papers', title: '1 paper needs attention', text: 'Insurance, Rig — 2 days left', on: '2026-12-13', until: '2026-12-16', art: 'bell' });
        expect(items.some((x) => x.kind === 'stock')).toBe(false);
    });
    it('one paper takes its date along, so the server can count the days; a list of papers does not', () => {
        const c = (ntRow) => collectItems('2026-12-24', { getElementById: (id) => (id === 'paperDueCard' ? { ...card(false, 'x', []), ntRow } : null) })[0];
        const one = { title: 'Insurance, Rig 1', sub: 'Ends 27 Dec, Rig vehicle', art: 'file-text', what: 'Insurance', who: 'Rig 1, TN45AB1234', till: '2026-12-27' };
        expect(c(one)).toEqual({ kind: 'papers', title: 'Insurance, Rig 1', text: 'Till 27 Dec', art: 'file-text', on: '2026-12-24', until: '2026-12-27', what: 'Insurance', who: 'Rig 1, TN45AB1234', till: '2026-12-27' });
        const two = c({ title: '2 papers due', sub: 'Insurance Rig 1, FC Rig 2', art: 'file-text', list: [one, one] });
        expect(two.till).toBeUndefined(); expect(two.text).toBe('Insurance Rig 1, FC Rig 2');
    });
    it('small Bills cards: the message is the card text, not the icon or "Stock ›"', () => {
        const small = {
            hidden: false,
            textContent: '⛽Rig 1 · Rig lorry · 1234 diesel low: about 40 L (0 bores)Stock ›',
            querySelector: (sel) => (sel === '.sh-bc-tx' ? { textContent: 'Rig 1 · Rig lorry · 1234 diesel low: about 40 L (0 bores)' } : null),
            querySelectorAll: () => []
        };
        const doc = { getElementById: (id) => (id === 'dieselLowCard' ? small : null) };
        const it0 = collectItems('2026-12-16', doc).find((x) => x.kind === 'stock');
        expect(it0.title).toBe('Rig 1, Rig lorry, 1234 diesel low: about 40 L (0 bores)');
    });
    it('hour text and every card has a kind', () => {
        expect([7, 8, 9, 18, 0, 12].map(hourText)).toEqual(['7 AM', '8 AM', '9 AM', '6 PM', '12 AM', '12 PM']);
        expect(Object.values(CARD_KIND)).toEqual(['storage', 'papers', 'service', 'emi', 'payments', 'stock', 'bits', 'hammers', 'hammers', 'stock', 'readings', 'attendance']);
    });
});

describe('Money spent (26 Dec 2026)', () => {
    it('an owner with New bill gets it once; switched off later it stays off', () => {
        const s = (v, ...kinds) => ({ v, apart: true, kinds });
        expect(kindsOf(s(3, 'bill', 'today'), 'owner')).toEqual(['bill', 'today', 'spent']);
        expect(kindsOf(s(2, 'bill'), 'owner')).toEqual(['bill', 'today', 'spent']);
        expect(kindsOf(s(4, 'bill'), 'owner')).toEqual(['bill']);
        expect(kindsOf(s(3, 'papers'), 'owner')).toEqual(['papers']);
        expect(kindsOf(s(4, 'papers', 'spent'), 'manager')).toEqual(['papers']);
        expect([undefined, 0, 3000, -1, 2.5].map(okSpent)).toEqual([5000, 0, 3000, 5000, 5000]);
    });
});

describe('phone reminders error text (audit 16 Dec 2026)', () => {
    it('never shows the raw database text', () => {
        expect(plainRpcError({ message: 'permission denied for function drillrig_push_save', code: '42501' })).toBe('Please sign in again, then try.');
        expect(plainRpcError({ message: 'JWT expired', code: 'PGRST301' })).toBe('Please sign in again, then try.');
        expect(plainRpcError(new TypeError('Failed to fetch'))).toBe('Could not reach DrillRig. Check the internet and try again.');
        expect(plainRpcError({ message: 'relation x does not exist' })).toBe('Could not save on this phone. Try again.');
        expect(plainRpcError(null)).toBe('Could not save on this phone. Try again.');
    });
});
