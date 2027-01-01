import { describe, it, expect } from 'vitest';
import { shouldOpen, subLine, MAX_ROWS } from '../src/features/reminders/openReminders.js';

describe("Today's reminders on open (owner 18 Dec 2026: once a day, again for a new one)", () => {
    const today = '2026-12-18';
    it('nothing due: never', () => {
        expect(shouldOpen({ sigs: [], seen: null, today })).toBe(false);
        expect(shouldOpen({ sigs: undefined, seen: null, today })).toBe(false);
    });
    it('first time, or a new day: yes', () => {
        expect(shouldOpen({ sigs: ['a|1|r'], seen: null, today })).toBe(true);
        expect(shouldOpen({ sigs: ['a|1|r'], seen: { day: '2026-12-17', sigs: ['a|1|r'] }, today })).toBe(true);
    });
    it('same day, same reminders (or fewer): no', () => {
        expect(shouldOpen({ sigs: ['a|1|r'], seen: { day: today, sigs: ['a|1|r', 'b|2|a'] }, today })).toBe(false);
    });
    it('same day, a new reminder (or one turned red): yes', () => {
        expect(shouldOpen({ sigs: ['a|1|r', 'c|3|a'], seen: { day: today, sigs: ['a|1|r'] }, today })).toBe(false); // on the bell (1 Jan 2027)
        expect(shouldOpen({ sigs: ['a|1|r'], seen: { day: today, sigs: ['a|1|a'] }, today })).toBe(false);
        expect(shouldOpen({ sigs: ['a|1|r'], seen: { day: today, sigs: null }, today })).toBe(false);
    });
    it('sub line counts reminders, new and urgent', () => {
        expect(subLine([{ fresh: true, urgent: true }])).toBe('1 reminder, 1 new, 1 urgent');
        expect(subLine([{}, { urgent: true }, {}])).toBe('3 reminders, 1 urgent');
        expect(subLine([{}, {}])).toBe('2 reminders');
    });
    it('shows at most 4 rows (the rest: + N more)', () => {
        expect(MAX_ROWS).toBe(4);
    });
});
