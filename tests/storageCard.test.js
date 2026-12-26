import { describe, it, expect } from 'vitest';
import { storageWarn, smallUsed, NEAR } from '../src/features/reminders/storageCard.js';

describe('phone storage card', () => {
    it('nothing while there is room and saves work', () => {
        expect(storageWarn({ pct: 40, signedIn: true })).toBeNull();
        expect(storageWarn({ pct: NEAR * 100 - 1 })).toBeNull();
    });
    it('nearly full (90 %): says the data is safe in the cloud when everything went up', () => {
        const w = storageWarn({ pct: 92.4, signedIn: true, unsent: 0 });
        expect(w.level).toBe('near');
        expect(w.title).toBe('Phone storage 92% full');
        expect(w.text).toMatch(/safe in the cloud/);
        expect(w.text).toMatch(/Free space on the phone/);
    });
    it('full (a save failed): red title; changes not sent yet → keep the app open with the internet', () => {
        expect(storageWarn({ failed: true, full: false, signedIn: true }).title).toBe('⚠ Not saved on this phone yet');
        const w = storageWarn({ failed: true, pct: 10, signedIn: true, unsent: 3 });
        expect(w.level).toBe('full');
        expect(w.title).toMatch(/not saved on this phone/);
        expect(w.text).toMatch(/^3 changes are not in the cloud yet: keep DrillRig open with the internet on until they go\./);
        expect(w.text).not.toMatch(/safe in the cloud/);
        expect(storageWarn({ failed: true, signedIn: true, unsent: 1 }).text).toMatch(/^1 change is not in the cloud yet.*until it goes/);
    });
    it('not signed in / never synced: never says "safe in the cloud"', () => {
        expect(storageWarn({ failed: true }).text).toMatch(/^Not in the cloud: download a backup now\./);
        expect(storageWarn({ pct: 95 }).text).toMatch(/download a backup soon/);
    });
    it('counts the small store in characters', () => {
        const m = new Map([['a', 'xx'], ['bb', 'yyy']]);
        const ls = { length: m.size, key: (i) => [...m.keys()][i], getItem: (k) => m.get(k) };
        expect(smallUsed(ls)).toBe(1 + 2 + 2 + 3);
    });
});
