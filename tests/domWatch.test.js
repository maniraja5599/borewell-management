import { describe, it, expect, vi, afterEach } from 'vitest';
import { within } from '../src/ui/domWatch.js';
import { popupList } from '../src/ui/scrollLock.js';
import { endSplash, opening } from '../src/ui/splash.js';

// Small stand-ins for page elements (the real page is checked in the e2e suites).
const node = (fits, kids = [], extra = {}) => ({ nodeType: 1, isConnected: true, firstElementChild: kids[0] || null, matches: () => fits, querySelectorAll: () => kids.filter((k) => k.matches()), getClientRects: () => [{}], ...extra });

describe('within', () => {
    it('the element itself and what is inside it, and never a text', () => {
        const box = node(true); const row = node(true, [box]);
        expect(within(row, 'x')).toEqual([row, box]);
        expect(within(node(false, [box]), 'x')).toEqual([box]);
        expect(within({ nodeType: 3 }, 'x')).toEqual([]);
        expect(within(null, 'x')).toEqual([]);
    });
});

describe('popupList', () => {
    afterEach(() => { vi.unstubAllGlobals(); });
    it('knows a popup that came later, and forgets one that went', () => {
        vi.stubGlobal('getComputedStyle', () => ({ visibility: 'visible', display: 'flex' }));
        const l = popupList({ querySelectorAll: () => [] });
        expect(l.open()).toBe(false);
        const pop = node(true);
        l.seen([{ type: 'childList', addedNodes: [node(false, [pop])] }]);
        expect(l.open()).toBe(true);
        pop.isConnected = false;
        expect(l.open()).toBe(false);
    });
    it('an element that turns into a popup by its class counts too', () => {
        vi.stubGlobal('getComputedStyle', () => ({ visibility: 'visible', display: 'flex' }));
        const l = popupList({ querySelectorAll: () => [] });
        l.seen([{ type: 'attributes', attributeName: 'class', target: node(true) }]);
        expect(l.open()).toBe(true);
    });
});

describe('the opening picture', () => {
    afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
    it('goes at the end of the start, with no extra waiting', () => {
        vi.useFakeTimers();
        const cls = new Set(['is-opening']); const mine = new Set(); let gone = false; const told = [];
        vi.stubGlobal('document', { documentElement: { classList: { contains: (c) => cls.has(c), remove: (c) => cls.delete(c) } }, getElementById: () => ({ classList: { add: (c) => mine.add(c) }, remove: () => { gone = true; } }) });
        vi.stubGlobal('window', { dispatchEvent: (e) => told.push(e.type) });
        vi.stubGlobal('requestAnimationFrame', (f) => setTimeout(f, 16));
        expect(opening()).toBe(true);
        endSplash();
        expect(opening()).toBe(false); expect(told).toEqual(['drillrig:opened']);
        vi.advanceTimersByTime(40); expect(mine.has('fade-out')).toBe(true);
        vi.advanceTimersByTime(300); expect(gone).toBe(true);
    });
});
