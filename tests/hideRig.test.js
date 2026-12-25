// The words of "Hide a rig" (src/features/team/hideRig.js). The days themselves: tests/sqlHideRig.test.js.
import { describe, it, expect } from 'vitest';
import { hideWords, lastBill, shownText, whyWords } from '../src/features/team/hideRig.js';

const to = { id: 'r1', name: 'Rig 1' };
describe('Hide a rig: what is said about its plan', () => {
    it('paid days go to the other rig; free days stay', () => {
        expect(hideWords('Rig 2', { days: 96 }, to)).toEqual({ move: 96, head: 'Rig 2 has 96 paid days left', line: 'They go to Rig 1', note: '' });
        expect(hideWords('Rig 2', { days: 1, free: 30, pending: 1 }, to)).toMatchObject({ move: 1, head: 'Rig 2 has 1 paid day left', note: 'A payment for Rig 2 is being checked. Its days go to Rig 1 too. Its 30 free days stay on Rig 2.' });
    });
    it('nothing paid: nothing is said (all users till 31 March 2027)', () => {
        for (const q of [null, {}, { days: 0, free: 40, pending: 0 }]) expect(hideWords('Rig 2', q, to)).toEqual({ move: 0, head: '', line: '', note: '' });
    });
    it('moved too often: never promises a move', () => {
        const w = hideWords('Rig 2', { days: 96, from: '2027-01-24T05:00:00Z' }, to);
        expect(w.move).toBe(0);
        expect(w.line + w.note).toMatch(/They stay on Rig 2.*24 Jan 2027/);
    });
    it('a payment that is being checked', () => { expect(hideWords('Rig 2', { days: 0, pending: 1 }, to)).toMatchObject({ move: 0, pays: true, line: 'Its days go to Rig 1' }); });
    it('Show again', () => {
        expect(shownText('Rig 2', { days: 96, active: true })).toBe('Rig 2 is back with its 96 paid days.');
        expect(shownText('Rig 2', { days: 0, active: true })).toBe('Rig 2 is back. It has its own plan again.');
        expect(shownText('Rig 2', { days: 0, active: false })).toMatch(/plan has ended: renew/);
    });
});

// Owner, 25 Dec 2026: "also show the user why the days are fewer". 299 and 199 are only examples.
describe('Hide a rig: why the days are not the same', () => {
    const word = (id) => ({ r1: 'first', r2: 'second', r3: 'third' })[id];
    const price = { first: 299, more: 199, half: false };
    const [r1, r2, r3] = [1, 2, 3].map((n) => ({ id: `r${n}`, name: `Rig ${n}` }));
    it('board 11B: the second rig is hidden', () => {
        const t = { ...r1, first: true, own: 96, owns: 96, gets: 64 };
        expect(whyWords(r2, { days: 96, first: false, price, rigs: [t] }, t, word)).toEqual({ title: 'Why 64 days and not 96?',
            rows: [['Rig 2, your second rig', '96 days at ₹199 a month', '₹637'], ['Rig 1, your first rig', '₹299 a month, so ₹637 is', '64 days']], end: 'You lose no money. All of the ₹637 goes to Rig 1.' });
    });
    it('board 11C: the first rig is hidden', () => {
        const t = { ...r2, first: true, own: 96, owns: 64, gets: 96 };
        expect(whyWords(r1, { days: 96, first: true, price, rigs: [t] }, t, word)).toEqual({ title: 'Why 64 days more and not 96?',
            rows: [['Rig 1 gives all its days', '96 days at ₹299 a month', '96 days'], ['Rig 2 had its own days', '96 days at ₹199 are, at ₹299', '64 days'], ['Rig 2 then has', '', '160 days']],
            end: 'You lose no money. Rig 2 is your only rig then, so it costs ₹299 a month like a first rig.' });
    });
    it('an early user sees the prices they really pay', () => {
        const t = { ...r1, first: true, own: 0, owns: 0, gets: 64 };
        const w = whyWords(r2, { days: 96, first: false, price: { ...price, half: true }, rigs: [t] }, t, word);
        expect(w.rows).toEqual([['Rig 2, your second rig', '96 days at ₹99.50 a month', '₹318'], ['Rig 1, your first rig', '₹149.50 a month, so ₹318 is', '64 days']]);
        expect(w.end).toMatch(/early user prices/);
    });
    it('three rigs: the days of the first go to the third, the second becomes the first: both are said', () => {
        const [b, c] = [{ ...r2, first: true, own: 96, owns: 64, gets: 64 }, { ...r3, first: false, own: 10, owns: 10, gets: 97 }];
        const w = whyWords(r1, { days: 64, first: true, price, rigs: [b, c] }, c, word);
        expect(w.title).toBe('Why 97 days and not 64?');
        expect(w.rows.map((x) => x[2])).toEqual(['₹638', '97 days', '64 days']);
        expect(w.end).toMatch(/Rig 2 is your first rig then, so it costs ₹299 a month\.$/);
    });
    it('nothing goes over, but the next rig is the first one now: its days are fewer, and it is said', () => {
        const [b, c] = [{ ...r2, first: true, own: 96, owns: 64, gets: 0 }, { ...r3, first: false, own: 0, owns: 0, gets: 0 }];
        for (const q of [{ days: 0 }, { days: 50, from: '2027-01-24T05:00:00Z' }]) expect(whyWords(r1, { ...q, first: true, price, rigs: [b, c] }, c, word)).toMatchObject({ title: 'Why 32 days less?', rows: [['Rig 2 has its own days', '96 days at ₹199 are, at ₹299', '64 days']] });
    });
    it('one price for all, or from one further rig to another: nothing to explain', () => {
        const t = { ...r1, first: true, own: 96, owns: 96, gets: 96 };
        expect(whyWords(r2, { days: 96, price: null, rigs: [t] }, t)).toBe(null);
        expect(whyWords(r2, { days: 96, price, first: false, rigs: [{ ...r3, first: false, own: 5, owns: 5, gets: 96 }] }, { ...r3, first: false, own: 5, owns: 5, gets: 96 })).toBe(null);
        for (const q of [null, {}]) expect(whyWords(r2, q, null)).toBe(null);
    });
});
describe('Which rig to hide: the last bill of a rig', () => {
    const now = Date.parse('2026-12-25T00:30:00+05:30');
    const t = (...dates) => lastBill({ history: dates.map((billDate) => ({ rigId: 'x', billDate })) }, 'x', now).text;
    it('counts India days; deleted, future and other rigs do not count', () => {
        expect([t('2026-12-25'), t('2026-12-24', '2026-10-01'), t('2026-12-22'), t('2026-11-13'), t(), t('2027-01-05')]).toEqual(['Last bill today', 'Last bill yesterday', 'Last bill 3 days ago', 'No bill for 42 days', 'No bill yet', 'No bill yet']);
        expect(lastBill({ history: [{ rigId: 'y', billDate: '2026-12-25' }, { rigId: 'x', billDate: '2026-12-25', deleted: true }] }, 'x', now).days).toBe(null);
    });
});
