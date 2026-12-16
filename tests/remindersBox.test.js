import { describe, it, expect } from 'vitest';
import { splitShown, ORDER } from '../src/features/reminders/remindersBox.js';

describe('1d reminders box', () => {
    it('most urgent first, top 3 open, rest behind Show more', () => {
        const r = splitShown(['unitSetupCard', 'stockLowCard', 'emiCard', 'paperDueCard', 'readingsCard'], false);
        expect(r.all).toEqual(['paperDueCard', 'emiCard', 'stockLowCard', 'readingsCard', 'unitSetupCard']);
        expect(r.shown).toEqual(['paperDueCard', 'emiCard', 'stockLowCard']);
        expect(r.extra).toBe(2);
        expect(splitShown(r.all, true).shown).toHaveLength(5);
    });
    it('nothing to show = nothing', () => {
        expect(splitShown([], false)).toEqual({ all: [], shown: [], extra: 0 });
        expect(ORDER[0]).toBe('storageCard'); // phone storage full comes first
        expect(ORDER[1]).toBe('paperDueCard');
    });
});
