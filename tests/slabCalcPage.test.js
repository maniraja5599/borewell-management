// The public page "Borewell slab rate calculator" (public/borewell-slab-rate-calculator.html): the same numbers as the app.
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { DEPTH_SLABS_DEFINITION } from '../src/config/constants.js';
import { calculateNewBoreSlabs } from '../src/core/slabEngine.js';

const pub = (f) => new URL(`../public/${f}`, import.meta.url);
const html = readFileSync(pub('borewell-slab-rate-calculator.html'), 'utf8');
const js = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const { STEPS, price } = new Function(`${js.slice(0, js.indexOf('const $ ='))}; return { STEPS, price };`)();

describe('the slab rate calculator page', () => {
    it('has the steps and first rates of the app', () => {
        expect(STEPS).toEqual(DEPTH_SLABS_DEFINITION.map((s) => [s.span, s.inc]));
        expect(html).toContain('id="base" inputmode="decimal" maxlength="7" autocomplete="off" value="90"');
    });
    it('gives the drilling amount of the app for every depth from 1 to 2,200 ft', () => {
        const slabRates = DEPTH_SLABS_DEFINITION.map((s) => ({ ...s, rate: s.defaultRate })); const rates = slabRates.map((s) => s.rate);
        for (let feet = 1; feet <= 2200; feet++) {
            const page = price(feet, rates).reduce((n, r) => n + r.amount, 0);
            expect(page, `${feet} ft`).toBe(calculateNewBoreSlabs({ slabRates, slabBufferFt: 0 }, feet, 90).totalCost);
        }
        expect(price(1000, rates).reduce((n, r) => n + r.amount, 0)).toBe(174000);
    });
    it('the example in the questions adds up and Google gets the same words', () => {
        expect(html).toContain('₹27,000 + ₹10,000 + ₹12,000 = ₹49,000');
        const faq = JSON.parse(html.match(/ld\+json">([\s\S]*?)<\/script>/)[1]).mainEntity;
        expect(faq).toHaveLength(3);
        for (const q of faq) { expect(html).toContain(`<h3>${q.name}</h3>`); expect(html).toContain(`<p>${q.acceptedAnswer.text}</p>`); }
    });
    it('every file and page it leads to exists, nothing comes from another website, the sitemap has it', () => {
        for (const [, u] of html.matchAll(/(?:href|src)="(?!https:|#)([^"]+)"/g)) expect(u === './' || existsSync(pub(u)), u).toBe(true);
        expect(html).not.toMatch(/<script[^>]+src=|<link[^>]+stylesheet|<img[^>]+https:/);
        expect(readFileSync(pub('sitemap.xml'), 'utf8')).toContain('<loc>https://drillrig.in/borewell-slab-rate-calculator.html</loc>');
    });
});
