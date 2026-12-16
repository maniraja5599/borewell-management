import { describe, it, expect } from 'vitest';
import { orderShown, ORDER, shownIds, remindersList } from '../src/features/reminders/remindersBox.js';

describe('reminders list (shown on the Notifications page)', () => {
    it('most urgent first, all of them (no Show more)', () => {
        expect(orderShown(['unitSetupCard', 'stockLowCard', 'emiCard', 'paperDueCard', 'readingsCard']))
            .toEqual(['paperDueCard', 'emiCard', 'stockLowCard', 'readingsCard', 'unitSetupCard']);
    });
    it('nothing to show = nothing; storage first, then papers', () => {
        expect(orderShown([])).toEqual([]);
        expect(ORDER[0]).toBe('storageCard'); // phone storage full comes first
        expect(ORDER[1]).toBe('paperDueCard');
    });
    it('no list before the app starts', () => {
        expect(remindersList()).toBe(null);
        expect(shownIds()).toEqual([]);
    });
});
