import { describe, it, expect } from 'vitest';
import { collectItems, hourText, CARD_KIND } from '../src/features/reminders/phoneReminders.js';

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
    it('hour text and every card has a kind', () => {
        expect([7, 8, 9, 18, 0, 12].map(hourText)).toEqual(['7 AM', '8 AM', '9 AM', '6 PM', '12 AM', '12 PM']);
        expect(Object.values(CARD_KIND)).toEqual(['papers', 'service', 'emi', 'payments', 'stock', 'stock', 'stock', 'readings']);
    });
});
