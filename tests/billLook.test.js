// Bill look (owner, 25 Dec 2026): 8 designs, 8 colours; nobody's bill changes by itself and no amount changes.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { COLORS, LOOKS, lookOf, lookText, paintLook } from '../src/features/bill/billLook.js';

const card = () => {
    const cls = new Set(['bill-receipt-card', 'bill-style-c']); const vars = {};
    return { cls, vars, classList: { toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)) }, style: { setProperty: (k, v) => { vars[k] = v; }, removeProperty: (k) => { delete vars[k]; } } };
};
const lum = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

describe('bill look', () => {
    it('8 designs and 8 colours, each once', () => {
        expect(LOOKS.map((x) => x.key)).toEqual(['clean', 'band', 'book', 'soft', 'grid', 'letter', 'modern', 'ink']);
        expect(new Set(COLORS.map((x) => x.key)).size).toBe(8);
    });
    it('nothing chosen = the bill as before: no class, the colour of the app stays', () => {
        for (const brand of [undefined, null, {}, { billLook: '', billColor: '' }, { theme: 'royal' }]) {
            const c = card(); paintLook(c, brand);
            expect([...c.cls]).toEqual(['bill-receipt-card', 'bill-style-c']);
            expect(c.vars['--bc-brand']).toBeUndefined();
        }
    });
    it('an unknown design or colour (a newer version, a broken row) falls back', () => {
        expect(lookOf({ billLook: 'neon', billColor: 'constructor', theme: 'zzz' })).toEqual({ look: 'clean', own: false, color: 'green' });
    });
    it('a design without its own colour takes the colour of the app', () => {
        expect(lookOf({ billLook: 'band', theme: 'crimson' })).toEqual({ look: 'band', own: false, color: 'red' });
        expect(lookText({ billLook: 'book', billColor: 'navy' })).toBe('Bill book · Navy');
    });
    it('one design at a time, and back to Clean leaves nothing behind', () => {
        const c = card();
        paintLook(c, { billLook: 'band', billColor: 'blue' }); paintLook(c, { billLook: 'soft', billColor: 'teal' });
        expect(c.cls.has('look-soft') && !c.cls.has('look-band')).toBe(true);
        expect(c.vars['--bc-brand']).toBe('#0f766e');
        paintLook(c, {});
        expect([...c.cls].some((x) => x.startsWith('look-'))).toBe(false);
        expect(c.vars['--bc-brand']).toBeUndefined();
    });
    it('white on the colour, and the dark colour on the light one, read well in the sun', () => {
        for (const { key, c: [main, dark, light] } of COLORS) {
            expect(contrast(main, '#ffffff'), `${key} main`).toBeGreaterThan(4.5);
            expect(contrast(dark, light), `${key} dark on light`).toBeGreaterThan(7);
        }
    });
    it('the styles only colour the paper: they never hide a line of the bill', () => {
        const css = readFileSync('src/styles/bill-looks.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
        for (const rule of css.match(/[^{}]+\{[^{}]*\}/g)) if (/display:\s*none|visibility:\s*hidden|font-size:\s*0/.test(rule.slice(rule.lastIndexOf('{')))) expect(rule).toMatch(/is-hidden|\[hidden\]|:empty/);
    });
});
