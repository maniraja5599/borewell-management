import { describe, it, expect } from 'vitest';
import { collectItems, hourText, CARD_KIND, plainRpcError } from '../src/features/reminders/phoneReminders.js';

// A tiny stand-in for document: cards with <strong> title and <small> lines.
const card = (hidden, title, lines) => ({
    hidden,
    textContent: title,
    querySelector: () => ({ textContent: title }),
    querySelectorAll: () => lines.map((t) => ({ textContent: t }))
});

describe('1d-2 phone reminders', () => {
    it('shown cards become items for 3 days; hidden cards do not', () => {
        const doc = { getElementById: (id) => ({ paperDueCard: card(false, '1 paper needs attention', ['Insurance · Rig — 2 days left']), stockLowCard: card(true, 'Pipes low', []) }[id] || null) };
        const items = collectItems('2026-12-13', doc);
        const p = items.find((x) => x.kind === 'papers' && x.on === '2026-12-13');
        expect(p).toEqual({ kind: 'papers', title: '1 paper needs attention', text: 'Insurance · Rig — 2 days left', on: '2026-12-13', until: '2026-12-16' });
        expect(items.some((x) => x.kind === 'stock')).toBe(false);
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
        expect(it0.title).toBe('Rig 1 · Rig lorry · 1234 diesel low: about 40 L (0 bores)');
    });
    it('hour text and every card has a kind', () => {
        expect([7, 8, 9, 18, 0, 12].map(hourText)).toEqual(['7 AM', '8 AM', '9 AM', '6 PM', '12 AM', '12 PM']);
        expect(Object.values(CARD_KIND)).toEqual(['storage', 'papers', 'service', 'emi', 'payments', 'stock', 'stock', 'service', 'stock', 'readings']);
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
