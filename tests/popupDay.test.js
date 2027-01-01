// One popup a day (src/ui/popupDay.js, owner 1 Jan 2027).
import { describe, it, expect } from 'vitest';
import { leaveToday } from '../src/ui/popupDay.js';
describe('one popup a day', () => {
    const today = '2027-01-01';
    it('the reminders leave a day to a popup that comes once, never two days running', () => {
        expect(leaveToday('2026-12-31', today, 1)).toBe(true);
        expect(leaveToday('2026-12-30', today, 1)).toBe(false); // it had its day and did not come: the reminders are back
        expect(leaveToday('2026-12-31', today, 0)).toBe(false);
        expect(leaveToday(undefined, today, 1)).toBe(false);
    });
});
