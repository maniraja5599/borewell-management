// Popups and the phone's keyboard (25 Dec 2026: on an iPhone popups stood in the middle of the screen).
import { describe, it, expect } from 'vitest';
import { kbSpace } from '../src/ui/kbFit.js';

describe('kbSpace', () => {
    it('no keyboard: nothing changes', () => expect(kbSpace({ full: 900, vh: 900, typing: true }).up).toBe(false));
    it('the phone still says "small" after the keyboard has gone: nothing changes', () => {
        expect(kbSpace({ full: 926, vh: 540, off: 40, typing: false })).toEqual({ up: false, top: 0, visible: 926, below: 0 });
    });
    it('a real keyboard: the popup is as tall as what is visible, the rest is behind the keyboard', () => {
        expect(kbSpace({ full: 900, vh: 560, typing: true })).toEqual({ up: true, top: 0, visible: 560, below: 340 });
        const s = kbSpace({ full: 900, vh: 560, off: 100, typing: true });
        expect(s.top + s.visible + s.below).toBe(900);
    });
    it('our number pad; an iPhone\'s old height does not count under it', () => {
        expect(kbSpace({ full: 900, vh: 900, pad: 280 })).toEqual({ up: true, top: 0, visible: 620, below: 280 });
        expect(kbSpace({ full: 900, vh: 560, pad: 280, ios: true })).toEqual({ up: true, top: 0, visible: 620, below: 280 });
        expect(kbSpace({ full: 900, vh: 560, pad: 280 })).toEqual({ up: true, top: 0, visible: 280, below: 620 });
    });
    it('a browser bar that comes and goes is not a keyboard', () => expect(kbSpace({ full: 900, vh: 820, typing: true }).up).toBe(false));
});
