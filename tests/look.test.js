import { describe, expect, it, beforeEach, vi } from 'vitest';
import postcss from 'postcss';
import { greens, greys, lines, letters, lookCss, moneyGreen } from '../scripts/lookCss.mjs';

const store = new Map();
vi.stubGlobal('localStorage', { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) });
const { COLOURS, SIZES, colourOf, colourVars, contrast, isNormal, mix, ownSteps, phoneLook, sizeShare } = await import('../src/ui/look.js');
const { viewportFor } = await import('../src/ui/phoneScale.js');
const { lookOf } = await import('../src/features/bill/billLook.js');
const { appLookIn } = await import('../src/features/ask/askLook.js');
const css = (s, from = 'x/units.css') => postcss([lookCss()]).process(s, { from }).css;

beforeEach(() => store.clear());
describe('colours of the business', () => {
    it('16 colours, each once, white words can be read on all of them', () => {
        expect(COLOURS).toHaveLength(16); expect(new Set(COLOURS.map((c) => c[0])).size).toBe(16); expect(new Set(COLOURS.map((c) => c[2])).size).toBe(16);
        for (const c of COLOURS) { expect(contrast(c[2], '#ffffff'), c[1]).toBeGreaterThan(4.5); expect(contrast(c[2], c[5]), c[1]).toBeGreaterThan(4.3); }
    });
    it('green sets nothing: the app looks as it always did', () => { expect(colourVars(COLOURS[0])).toEqual({}); expect(colourOf({})[0]).toBe('emerald'); expect(colourOf({ theme: 'from a newer app' })[0]).toBe('emerald'); expect(colourOf(null)[0]).toBe('emerald'); });
    it('an own colour: too light = darker until it can be read, a broken one = green', () => {
        for (const c of ['#ffff00', '#ffffff', '#00ffcc', '#ff8800', '#000000', '#123456']) { const s = ownSteps(c); expect(contrast(s[2], '#ffffff'), c).toBeGreaterThanOrEqual(5); expect(contrast(s[3], '#ffffff')).toBeGreaterThan(7); }
        expect(ownSteps('#123456')[2]).toBe('#123456');
        for (const c of ['', 'red', '#12', undefined, '#12345g']) expect(colourOf({ theme: 'own', themeColor: c })[0]).toBe('emerald');
        expect(colourOf({ theme: 'own', themeColor: '#123456' })[0]).toBe('own');
    });
    it('every name lookCss uses is set', () => {
        const v = colourVars(COLOURS[1]); for (const s of ['deep', 'dark', 'main', 'mid', 'light', 'soft']) { expect(v[`--t-${s}`]).toMatch(/^#[0-9a-f]{6}$/); expect(v[`--t-${s}-n`]).toMatch(/^\d+, \d+, \d+$/); }
        expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
    });
    it('the bill: 8 colours, each app colour has one', () => {
        expect(['wine', 'navy', 'ocean', 'olive', 'pink', 'coffee'].map((t) => lookOf({ theme: t }).color)).toEqual(['red', 'navy', 'blue', 'green', 'red', 'orange']);
        expect(['#2244ff', '#ff1111', '#119933', '#777777', '#8822ee'].map((c) => lookOf({ theme: 'own', themeColor: c }).color)).toEqual(['blue', 'red', 'green', 'black', 'purple']);
        expect(lookOf({ theme: 'own' }).color).toBe('green'); expect(lookOf({ theme: 'wine', billColor: 'teal' }).color).toBe('teal');
    });
});
describe('the style files', () => {
    it('a green gets a name and keeps its own colour for the green look', () => {
        expect(greens('#15803d')).toBe('var(--t-main, #15803d)'); expect(greens('1px solid #bbf7d0')).toBe('1px solid var(--t-light, #bbf7d0)');
        expect(greens('0 2px 8px rgba(21, 128, 61, 0.2)')).toBe('0 2px 8px rgba(var(--t-main-n, 21, 128, 61), 0.2)');
        expect(greens('var(--brand-primary, #15803d)')).toBe('var(--brand-primary, #15803d)');
        for (const c of ['#1d4ed8', '#dc2626', '#64748b', '#ffffff', '#0f1a14', '#0f766e', 'url(#a15803d)']) expect(greens(c, true)).toBe(c);
        expect(greens('#22c55e', true)).toBe('#22c55e'); // a light green word says "good"
    });
    it('greys and lines for Sunlight', () => { expect(greys('#64748b')).toBe('var(--s-mut, #64748b)'); expect(greys('#0f172a')).toBe('#0f172a'); expect(lines('1px solid #e2e8f0')).toBe('1px solid var(--s-line, #e2e8f0)'); expect(lines('1px solid #ffffff')).toBe('1px solid #ffffff'); });
    it('money stays green, also where the colour of the business was used', () => {
        expect(css('.cash-got { color: #15803d }')).toBe('.cash-got { color: #15803d }'); expect(moneyGreen('var(--v3-pri)')).toBe('#15803d');
        expect(css('.status-pill.paid { background: var(--v3-pri-soft) }')).toContain('#f0fdf4'); expect(css('.save { background: #15803d }')).toContain('--t-main');
        expect(css('.bill { color: #15803d }', 'x/bill-paper-c.css')).toBe('.bill { color: #15803d }');
    });
    it('the letters get a line of their own', () => {
        expect(letters("'Plus Jakarta Sans', Inter, sans-serif")).toBe('var(--f-head, "Plus Jakarta Sans"), var(--f-body, Inter), sans-serif');
        expect(css('.a { font: 700 14px/1 Inter, sans-serif }')).toMatch(/font: 700 14px\/1 Inter, sans-serif;\s*font-family: var\(--f-body, Inter\), sans-serif/);
        expect(css('.a { font: 700 14px/1 Inter, sans-serif }', 'x/bill-paper-c.css')).not.toContain('--f-');
    });
    it('less movement = the rules of the phone setting once more', () => { expect(css('@media (prefers-reduced-motion: reduce) { .a { animation: none } }')).toContain('html.is-calm .a { animation: none }'); });
});
describe('this phone', () => {
    it('nothing chosen or broken = normal', () => { expect(isNormal()).toBe(true); store.set('drillrig_look', '{bad'); expect(isNormal()).toBe(true); store.set('drillrig_look', '{"size":"huge","letters":"x","sun":1}'); expect(isNormal()).toBe(true); });
    it('letter size: the page is drawn less wide and always fits the glass', () => {
        for (const w of [320, 360, 375, 390, 411, 412, 428, 430, 440, 480, 820]) for (const [k] of SIZES) {
            const c = viewportFor(w, sizeShare(k)); if (k === 'normal') { expect(c).toBe(viewportFor(w)); continue; }
            const page = Number(/width=(\d+)/.exec(c)[1]); const scale = Number(/initial-scale=([\d.]+)/.exec(c)[1]);
            expect(page * scale, `${w} ${k}`).toBeLessThanOrEqual(w + 1e-6); expect(page * scale).toBeGreaterThan(w - 0.1); expect(c).toContain(`maximum-scale=${scale}`);
        }
        expect(viewportFor(390, sizeShare('xl'))).toMatch(/^width=358,/); expect(viewportFor(428, sizeShare('large'))).toMatch(/^width=389,/); expect(phoneLook().size).toBe('normal');
    });
});
describe('Chittu', () => {
    const now = { size: 'normal' }; const said = (q, n = now) => { const w = appLookIn(q, n); if (w) delete w.do; return w; };
    it('understands it in six languages', () => {
        for (const q of ['Make the letters bigger', 'font size bigger', 'ezhuthu perusu pannu', 'எழுத்தை பெருசு பண்ணு', 'अक्षर बड़े करो', 'ಅಕ್ಷರ ದೊಡ್ಡದು ಮಾಡು', 'అక్షరాలు పెద్దవి చెయ్యి', 'അക്ഷരം വലുതാക്കൂ']) expect([q, said(q)]).toEqual([q, { size: 'large' }]);
        expect(said('letters smaller', { size: 'xl' })).toEqual({ size: 'large' }); expect(said('very big letters')).toEqual({ size: 'xl' }); expect(said('letters normal', { size: 'xl' })).toEqual({ size: 'normal' });
        expect(said('sunlight on')).toEqual({ sun: true }); expect(said('veyil la theriyala')).toEqual({ sun: true }); expect(said('sunlight off pannu')).toEqual({ sun: false });
        expect(said('app colour blue')).toEqual({ colour: 'royal' }); expect(said('change app colour to ocean')).toEqual({ colour: 'ocean' }); expect(said('app colour pink ah maathu')).toEqual({ colour: 'pink' });
        expect(said('use poppins font')).toEqual({ letters: 'poppins' }); expect(said('less movement')).toEqual({ calm: true }); expect(said('animation off')).toEqual({ calm: true }); expect(said('buzz on')).toEqual({ buzz: true }); expect(said('back to normal look')).toEqual({ reset: true }); expect(said('app look normal')).toEqual({ reset: true });
    });
    it('leaves the rest alone', () => { for (const q of ['bill colour blue', 'rig 1 colour red', 'what is the letter size?', 'big bill', 'enda bill', 'who is on', 'diesel 5000', 'letterhead bill', 'rain or sun today', 'app colour change']) expect([q, said(q)]).toEqual([q, null]); });
});
