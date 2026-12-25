// The public page "Borewell bill format" (public/borewell-bill-format.html, owner 25 Dec 2026, canvas board 16): what it says adds up, its files are there.
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';

const pub = (f) => new URL(`../public/${f}`, import.meta.url);
const html = readFileSync(pub('borewell-bill-format.html'), 'utf8');
const text = html.replace(/<(script|style)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const rs = (t) => Number(t.replace(/[^\d]/g, ''));

describe('the bill format page', () => {
    it('the example bill: feet x rate = amount, all together = the total, less the advance = the balance', () => {
        const rows = [...html.matchAll(/<tr><td>(.*?)<\/td><td>(\d*)<\/td><td>(₹?\d*)<\/td><td>(₹[\d,]+)<\/td><\/tr>/g)].map((m) => [rs(m[2]), rs(m[3]), rs(m[4])]);
        expect(rows).toHaveLength(5);
        for (const [feet, rate, amount] of rows) if (feet) expect(feet * rate).toBe(amount);
        const total = rows.reduce((n, r) => n + r[2], 0);
        expect(total).toBe(60500);
        expect(text).toContain('Total ₹60,500');
        expect(text).toContain('− ₹20,000');
        expect(text).toContain('Balance to pay ₹40,500');
        expect(27000 + 10000 + 5500).toBe(42500);
        expect(text).toContain('₹27,000 + ₹10,000 + ₹5,500 = ₹42,500');
    });
    it('every number on the bill is explained, 1 to 8', () => {
        const bill = html.slice(html.indexOf('<div class="bill">'), html.indexOf('<ol class="need">')); const list = html.slice(html.indexOf('<ol class="need">'), html.indexOf('</ol>'));
        for (const part of [bill, list]) expect([...part.matchAll(/<span class="n"[^>]*>(\d)<\/span>/g)].map((m) => Number(m[1]))).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    });
    it('every file and page it leads to exists; nothing is loaded from another website', () => {
        for (const [, u] of html.matchAll(/(?:href|src)="(?!https:|#)([^"]+)"/g)) expect(u === './' || existsSync(pub(u)), u).toBe(true);
        for (const f of ['pdf', 'xlsx']) { const n = statSync(pub(`borewell-bill-format.${f}`)).size; expect(n).toBeGreaterThan(5000); expect(n).toBeLessThan(200000); }
        expect(html).not.toMatch(/<script(?![^>]*ld\+json)|<link[^>]+stylesheet|<img[^>]+https:/);
    });
    it('the logo at the top is finger size too (it was 30 px high)', () => {
        expect(html).toMatch(/\.top a:first-child \{[^}]*min-height: 44px/);
    });
    it('the example numbers do not become call links on an iPhone (seen on the real one, 25 Dec 2026)', () => {
        expect(html).toContain('<meta name="format-detection" content="telephone=no">');
    });
    it('Google finds it: own title, description, address, and its line in the sitemap', () => {
        expect(html).toMatch(/<title>Borewell Bill Format/);
        expect(html).toContain('<link rel="canonical" href="https://drillrig.in/borewell-bill-format.html">');
        expect(readFileSync(pub('sitemap.xml'), 'utf8')).toContain('<loc>https://drillrig.in/borewell-bill-format.html</loc>');
        expect(() => JSON.parse(html.match(/ld\+json">([\s\S]*?)<\/script>/)[1])).not.toThrow();
    });
});
