// The words of "Hide a rig" and "Show again", what "Add rig" costs (one last date for all rigs, owner 28 Dec 2026). The server: tests/sqlOneDate.test.js.
import { describe, it, expect } from 'vitest';
import { hideWords, shownText } from '../src/features/team/hideRig.js';
import { showWords } from '../src/features/team/rigActions.js';
import { addRigPlan } from '../src/features/team/addRig.js';

const now = Date.parse('2027-06-05T06:00:00Z'); const END = '2028-03-31T18:29:59Z';
const prices = { month: [359, 179, 119, 99], year: [2999, 1499, 999, 799] };
const rig = (id, paid_until = END, more = {}) => ({ id, name: id, archived: false, trial_ends_at: '2027-03-31T18:29:59Z', paid_until, ...more });
const plan = { early: true, half_until: END, period: 12 };

describe('Hide a rig: what is said about its plan', () => {
    it('nothing paid: nothing is said', () => { for (const q of [null, {}, { till: null, waits: 0 }]) expect(hideWords('Rig 2', q)).toBe(null); });
    it('paid: the plan stays, no other rig gets a day, the place can be used', () => {
        const w = hideWords('Rig 2', { till: END, paid: 2, waits: 0 });
        expect(w.lines).toEqual(['2 rigs are paid till 31 Mar 2028. Your other rigs get no more days, and no money comes back.']);
        expect(w.can).toEqual(['Show Rig 2 again, nothing to pay', 'Add a new lorry in its place, nothing to pay']);
        expect(hideWords('Rig 2', { till: END, paid: 1 }).lines[0]).toMatch(/^This rig is paid till/);
    });
    it('a payment that is being checked', () => { expect(hideWords('Rig 2', { waits: 1 }).lines).toEqual(['A payment for Rig 2 is being checked. What it pays for waits here too.']); });
    it('it is back', () => { expect(shownText('Rig 2', { active: true })).toBe('Rig 2 is back.'); expect(shownText('Rig 2', { active: false })).toMatch(/Pay for it/); });
});

describe('Add rig: what it costs', () => {
    const cost = (rigs, at = now, more = {}) => addRigPlan({ rigs, prices, plan, now: at, ...more });
    it('free time, nobody has a plan: nothing now, its first year and the year after', () => {
        expect(cost([rig('a', null)], Date.parse('2027-01-10T06:00:00Z'), { plan: { early: true } })).toMatchObject({ kind: 'free', year: 749, full: 1499 });
        expect(cost([rig('a', null)], Date.parse('2027-01-10T06:00:00Z'), { prices: null })).toMatchObject({ kind: 'free', year: null }); // the Play app: no price
    });
    it('a plan is on: only the days till its date', () => { expect(cost([rig('a')])).toMatchObject({ kind: 'gap', days: 301, total: 618, till: Date.parse(END) }); });
    it('a hidden rig has a paid place: nothing to pay', () => { expect(cost([rig('a'), rig('h', END, { archived: true })])).toMatchObject({ kind: 'place', paid: 2, used: 1 }); });
    it('the place came to that rig less than 30 days ago: pay for now, and the day it may move', () => {
        const from = new Date(now + 9 * 864e5).toISOString(); const h = rig('h', END, { archived: true, place_from: from });
        expect(cost([rig('a'), h])).toMatchObject({ kind: 'gap', total: 412, wait: Date.parse(from) }); // the hidden place is paid: this one is the third
        expect(cost([rig('a'), h], now + 10 * 864e5).kind).toBe('place');
        expect(cost([rig('a'), h], now, { own: h }).kind).toBe('place'); // shown again: it is its own place
        expect(hideWords('Rig 2', { till: END, paid: 2, place_from: from }, now).can[1]).toMatch(/^Add a new lorry in its place from \d+ \w+ \d{4}, nothing to pay$/);
    });
    it('a hidden rig whose time is shorter does not count as a place', () => { expect(cost([rig('a'), rig('h', '2027-07-01T00:00:00Z', { archived: true })]).kind).toBe('gap'); });
    it('30 days or less: renew together, or only the days (never less than a month)', () => {
        const q = cost([rig('a')], Date.parse('2028-03-10T06:00:00Z'));
        expect(q).toMatchObject({ kind: 'soon', total: 89 }); expect(new Date(q.allTill).toISOString().slice(0, 10)).toBe('2029-03-31');
    });
    it('the plan has ended: one payment for all rigs', () => { expect(cost([rig('a')], Date.parse('2028-05-01T06:00:00Z'))).toMatchObject({ kind: 'start', all: 2999 + 1499 }); });
    it('no price on this phone: no number is made up', () => { expect(cost([rig('a')], now, { prices: null })).toEqual({ kind: 'ask', till: Date.parse(END) }); });
    it('show again: its own days count, and only what is missing is paid', () => {
        const back = rig('h', END, { archived: true }); const words = (r, rigs) => showWords(r, addRigPlan({ rigs, prices, plan, own: r, now }), Date.parse(r.paid_until || r.trial_ends_at), now);
        expect(words(back, [rig('a'), back])).toMatchObject({ days: 301, pay: 0 });
        const old = rig('h', null, { archived: true }); expect(words(old, [rig('a'), old])).toEqual({ days: 0, line: '₹618 for 301 days, till 31 Mar 2028, the date of your other rigs.', pay: 618 });
    });
});
