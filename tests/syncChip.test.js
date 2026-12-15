import { describe, it, expect } from 'vitest';
import { syncWhen, syncChipView } from '../src/features/account/syncChip.js';

const at = (y, m, d, h, min) => new Date(y, m - 1, d, h, min).getTime();
const NOW = at(2026, 12, 15, 18, 50);

describe('Menu sync chip (S1): cloud + short time', () => {
    it('now, clock time today, Yest, date', () => {
        expect(syncWhen(NOW - 20e3, NOW)).toBe('now');
        expect(syncWhen(at(2026, 12, 15, 18, 42), NOW)).toBe('6:42 pm');
        expect(syncWhen(at(2026, 12, 15, 9, 5), NOW)).toBe('9:05 am');
        expect(syncWhen(at(2026, 12, 15, 0, 7), NOW)).toBe('12:07 am');
        expect(syncWhen(at(2026, 12, 14, 23, 59), NOW)).toBe('Yest');
        expect(syncWhen(at(2026, 12, 12, 10, 0), NOW)).toBe('12 Dec');
        expect(syncWhen(null, NOW)).toBe('');
    });
    it('a short word for every state', () => {
        expect(syncChipView('ok', NOW - 5e3, NOW)).toEqual({ ic: 'cloud-check', text: 'now' });
        expect(syncChipView('syncing').text).toBe('Syncing');
        expect(syncChipView('offline').text).toBe('Offline');
        expect(syncChipView('error').text).toBe('Retry');
        expect(syncChipView('blocked').text).toBe('Paused');
    });
});
