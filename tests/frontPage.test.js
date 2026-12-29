import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { exampleBill, exampleStock, rigPrice, wantsFrontPage } from '../src/features/account/frontPage.js';
import { asPrices } from '../src/features/pay/listPrices.js';
import { priceProblem } from '../src/admin/pricesCard.js';
import { CLOUD } from '../src/config/cloud.js';
import { LIST_PRICES } from '../src/config/plans.js';
import { HELP_TOPICS } from '../src/features/help/helpTopics.js';
import { guideHtml } from '../tools/guidePage.mjs';

describe('drillrig.in front page: only for a person who does not know DrillRig yet', () => {
    it('a first visit in a browser sees it', () => {
        expect(wantsFrontPage()).toBe(true);
        expect(wantsFrontPage({ bills: 0, installed: false, invited: false, mail: '', myWork: false, before: false })).toBe(true);
    });
    it.each([['bills on this phone', { bills: 3 }], ['the installed app', { installed: true }], ['an invitation', { invited: true }], ['a mail found with the mobile number', { mail: 'a•••b@gmail.com' }], ['a staff page', { myWork: true }], ['signed in here before', { before: true }]])('%s: the sign-in page', (_, one) => {
        expect(wantsFrontPage(one)).toBe(false);
    });
});

describe('the example bill', () => {
    it.each([[100, 43000], [300, 61000], [310, 62000], [620, 101800], [1000, 208000]])('%i ft = %i', (feet, total) => { expect(exampleBill(feet).total).toBe(total); });
    it('each step on its own line, then pipe and bata', () => { expect(exampleBill(450).rows.map((r) => [r.name, r.amount])).toEqual([['1 to 300', 27000], ['301 to 400', 10000], ['401 to 450', 6000], ['Casing 7"', 32000], ['Bata', 2000]]); });
});

describe('the example stock', () => {
    it('any depth: nothing below zero, low is told', () => {
        for (let ft = 300; ft <= 1000; ft += 10) for (const [, , big, part] of exampleStock(ft)) { expect(big).not.toMatch(/-|−|NaN|^0/); expect(part).toBeGreaterThanOrEqual(0); expect(part).toBeLessThanOrEqual(1); }
        expect(exampleStock(620).map((x) => x[5])).toEqual([false, false, false]);
        expect(exampleStock(1000).map((x) => x[2])).toEqual(['16 left', '70 L', 'Service now']);
    });
});

describe('the price for their rigs', () => {
    it('half in the first year, the full price next to it, for a year and a month', () => {
        expect([1, 2, 3, 5].map((n) => { const p = rigPrice(n, 12, true); return [p.now, p.full]; })).toEqual([[1499, 2999], [2248, 4498], [2747, 5497], [3545, 7095]]);
        expect(rigPrice(1, 1, true)).toEqual({ now: 179, full: 359, rows: [['1st rig', 179]] });
        expect(rigPrice(5, 12, false).now).toBe(7095); // who joins after the free time pays the full price
    });
    it('the lines always add up to the total', () => {
        for (const prices of [LIST_PRICES, { month: [333, 211, 101, 99], year: [2777, 1999, 1001, 777] }]) for (const early of [true, false]) for (const m of [1, 12]) for (let n = 1; n <= 20; n++) {
            const p = rigPrice(n, m, early, prices); expect(p.rows.reduce((t, r) => t + r[1], 0)).toBe(p.now);
        }
        expect(rigPrice(7, 12, true).rows.map((r) => r[0])).toEqual(['1st rig', '2nd rig', '3rd rig', '4th to 7th rig']);
    });
});

describe('one place for the prices (owner, 28 Dec 2026)', () => {
    const terms = readFileSync(new URL('../public/terms.html', import.meta.url), 'utf8');
    const script = readFileSync(new URL('../public/terms-prices.js', import.meta.url), 'utf8');
    const rs = (n) => `₹${n.toLocaleString('en-IN')}`;
    it('without internet the Terms page and the front page show the same prices', () => {
        const table = (id) => [...terms.split(`<tbody id="${id}">`)[1].split('</tbody>')[0].matchAll(/<tr><td>([^<]*rig[^<]*)<\/td><td>(₹[\d,]+)<\/td><td>(₹[\d,]+)<\/td><\/tr>/g)].map((m) => m.slice(1, 4));
        expect(table('prices').map((r) => r.slice(1))).toEqual(LIST_PRICES.year.map((y, i) => [rs(y), rs(LIST_PRICES.month[i])]));
        // Owner, 29 Dec 2026: an owner of 2 rigs asked "how much for a year?": the page says the sum itself.
        expect(table('sums')).toEqual([1, 2, 3].map((n) => { const p = rigPrice(n, 12, true); return [n === 1 ? '1 rig' : `${n} rigs together`, rs(p.now), rs(p.full)]; }));
        const half = LIST_PRICES.year.map((y) => rs(y - Math.round(y / 2)));
        expect(terms).toContain(`<span id="half">${half.slice(0, 3).join(', ')} and ${half[3]}</span>`);
    });
    it('the script of the Terms page asks the same server', () => { expect(script).toContain(`${CLOUD.supabaseUrl}/rest/v1/rpc/drillrig_list_prices`); expect(script).toContain(CLOUD.supabasePublishableKey); });
    it('no other file of the app has a price written in it', () => {
        for (const f of ['features/account/frontPage.js', 'features/team/planPage.js', 'features/pay/payUI.js', 'features/pay/payMath.js', 'features/team/addRig.js', 'features/help/helpTopics.js']) expect(readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8')).not.toMatch(/2,?999|1,?499|₹359|₹179/);
        expect(guideHtml()).not.toMatch(/2,999|1,499|₹359|₹179/);
    });
    it('an answer that is not a price list is not used', () => {
        expect(asPrices({ month: [1, 1], year: [9, 9], on: true })).toEqual({ month: [1, 1], year: [9, 9] });
        for (const bad of [null, {}, { month: [1], year: [] }, { month: [1], year: ['9'] }, { month: [0], year: [9] }]) expect(asPrices(bad)).toBe(null);
    });
    it('super admin: wrong numbers are not saved', () => {
        expect(priceProblem(LIST_PRICES)).toBe('');
        expect(priceProblem({ ...LIST_PRICES, year: [2999, 3999, 999, 799] })).toMatch(/further rig/);
        expect(priceProblem({ ...LIST_PRICES, year: [2999, 1499, 999, NaN] })).toMatch(/whole number/);
        expect(priceProblem({ year: [5000, 1499, 999, 799], month: LIST_PRICES.month })).toMatch(/12 months/);
    });
});

describe('the guide page', () => {
    const html = guideHtml();
    it('has every topic of the Help guide once', () => { for (const t of HELP_TOPICS) expect(html.split(`<article id="${t.id}">`)).toHaveLength(2); expect(html).not.toMatch(/undefined|\[object/); });
});
