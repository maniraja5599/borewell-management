import { describe, it, expect } from 'vitest';
import { legalLink } from '../src/ui/legalPage.js';
const here = 'https://drillrig.in/index.html';
describe('Terms and Privacy open inside the app', () => {
    it('knows our own reading pages', () => {
        expect(legalLink('./terms.html#pricing', here)).toEqual({ file: 'terms.html', hash: 'pricing' });
        expect(legalLink('./privacy.html', here)).toEqual({ file: 'privacy.html', hash: '' });
    });
    it('leaves every other link alone', () => {
        for (const h of ['dashboard.html', './index.html', 'https://policies.google.com/privacy', 'https://x.com/terms.html', '#', 'tel:123', 'https://wa.me/1']) expect(legalLink(h, here)).toBe(null);
    });
});
