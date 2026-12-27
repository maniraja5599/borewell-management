import { describe, expect, it } from 'vitest';
import { exampleBill, wantsFrontPage } from '../src/features/account/frontPage.js';

describe('drillrig.in front page: only for a person who does not know DrillRig yet', () => {
    it('a first visit in a browser sees it', () => {
        expect(wantsFrontPage()).toBe(true);
        expect(wantsFrontPage({ bills: 0, installed: false, invited: false, mail: '', myWork: false, before: false })).toBe(true);
    });
    it.each([['bills on this phone', { bills: 3 }], ['the installed app', { installed: true }], ['an invitation', { invited: true }], ['a mail found with the mobile number', { mail: 'a•••b@gmail.com' }], ['a staff page', { myWork: true }], ['signed in here before', { before: true }]])('%s: the sign-in page', (_, one) => {
        expect(wantsFrontPage(one)).toBe(false);
    });
});

describe('the example bill of the slider', () => {
    it.each([[100, 27000], [300, 45000], [310, 46000], [500, 67000], [800, 125000]])('%i ft = %i', (feet, total) => { expect(exampleBill(feet).total).toBe(total); });
    it('each step on its own line, then pipe and bata', () => { expect(exampleBill(450).rows.map((r) => [r.name, r.amount])).toEqual([['1 to 300 ft', 27000], ['301 to 400 ft', 10000], ['401 to 450 ft', 6000], ['Casing pipe, 40 ft', 16000], ['Bore bata', 2000]]); });
});
