import { describe, it, expect, beforeAll } from 'vitest';
import { anyPopupOpen, shown, POPUP_SEL } from '../src/ui/scrollLock.js';

// No DOM in unit tests: small stand-ins for popups (the real page is checked in e2e/popupscroll).
const node = (rects, style = {}) => ({ getClientRects: () => (rects ? [{}] : []), style: { visibility: 'visible', display: 'flex', ...style } });
const root = (...nodes) => ({ querySelectorAll: (sel) => { expect(sel).toBe(POPUP_SEL); return nodes; } });

beforeAll(() => { globalThis.getComputedStyle = (n) => n.style; });

describe('scrollLock', () => {
    it('knows every kind of popup', () => {
        for (const c of ['.tm-overlay', '.sw-overlay', '.rig-sheet-overlay', '.cust-popup-backdrop', '.unsaved-overlay', '.bpp-overlay', '.dup-bill-overlay', '.logo-crop-overlay', '.ob-overlay', '.rw-backdrop']) expect(POPUP_SEL).toContain(c);
    });
    it('no popup, or popups not on screen → page not locked', () => {
        expect(anyPopupOpen(root())).toBe(false);
        expect(anyPopupOpen(root(node(false), node(false)))).toBe(false);
    });
    it('one popup on screen → page locked', () => {
        expect(anyPopupOpen(root(node(false), node(true)))).toBe(true);
    });
    it('hidden popups do not count', () => {
        expect(shown(node(true, { visibility: 'hidden' }))).toBe(false);
        expect(shown(node(true, { display: 'none' }))).toBe(false);
        expect(shown(null)).toBe(false);
    });
});
