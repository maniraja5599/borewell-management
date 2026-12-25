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

// Owner, 25 Dec 2026: "also show the user why the days are fewer", then a price for each place: 299, 179, 119, 99.
describe('Hide a rig: why the days are not the same', () => {
    const price = { steps: [299, 179, 119, 99], half: false };
    const rig = (n, was, step, own, owns, gets = 0) => ({ id: `r${n}`, name: `Rig ${n}`, was, step, own, owns, gets });
    const [r1, r2] = [1, 2].map((n) => ({ id: `r${n}`, name: `Rig ${n}` }));
    it('board 11B: the second rig is hidden', () => {
        const t = rig(1, 1, 1, 96, 96, 58);
        expect(whyWords(r2, { days: 96, step: 2, price, rigs: [t] }, t)).toEqual({ title: 'Why 58 days and not 96?',
            rows: [['Rig 2, your second rig', '96 days at ₹179 a month', '₹573'], ['Rig 1, your first rig', '₹299 a month, so ₹573 is', '58 days']], end: 'You lose no money. All of the ₹573 goes to Rig 1.' });
    });
    it('board 11C: the first rig is hidden', () => {
        const t = rig(2, 2, 1, 96, 58, 96);
        expect(whyWords(r1, { days: 96, step: 1, price, rigs: [t] }, t)).toEqual({ title: 'Why 58 days more and not 96?',
            rows: [['Rig 1 gives all its days', '96 days at ₹299 a month', '96 days'], ['Rig 2 had its own days', '96 days at ₹179 are, at ₹299', '58 days'], ['Rig 2 then has', '', '154 days']],
            end: 'You lose no money. Rig 2 is your only rig then, so it costs ₹299 a month like a first rig.' });
    });
    it('an early user sees the prices they really pay', () => {
        const t = rig(1, 1, 1, 0, 0, 58);
        const w = whyWords(r2, { days: 96, step: 2, price: { ...price, half: true }, rigs: [t] }, t);
        expect(w.rows).toEqual([['Rig 2, your second rig', '96 days at ₹89.50 a month', '₹286'], ['Rig 1, your first rig', '₹149.50 a month, so ₹286 is', '58 days']]);
        expect(w.end).toMatch(/early user prices/);
    });
    it('five rigs, the first one is hidden: every rig that moves up is said, the last ones stay as they are', () => {
        const rigs = [rig(2, 2, 1, 96, 58), rig(3, 3, 2, 96, 64), rig(4, 4, 3, 96, 80), rig(5, 5, 4, 96, 96, 290)];
        const w = whyWords(r1, { days: 96, step: 1, price, rigs }, rigs[3]);
        expect(w.title).toBe('Why 290 days and not 96?');
        expect(w.rows).toEqual([['Rig 1, your first rig', '96 days at ₹299 a month', '₹957'], ['Rig 5, your fourth rig', '₹99 a month, so ₹957 is', '290 days'],
            ['Rig 2 has its own days', '96 days at ₹179 are, at ₹299', '58 days'], ['Rig 3 has its own days', '96 days at ₹119 are, at ₹179', '64 days'], ['Rig 4 has its own days', '96 days at ₹99 are, at ₹119', '80 days']]);
        expect(w.end).toBe('You lose no money. All of the ₹957 goes to Rig 5. Rig 2, Rig 3, Rig 4 move up one place, and a higher place costs more.');
        const to = { ...rigs[1], gets: 160 }; const x = whyWords(r1, { days: 96, step: 1, price, rigs: [rigs[0], to, rigs[2], rigs[3]] }, to);
        expect(x.title).toBe('Why 128 days more and not 160?');
        expect(x.rows.map((r) => r[0])).toEqual(['Rig 1 gives all its days', 'Rig 3 had its own days', 'Rig 3 then has', 'Rig 2 has its own days', 'Rig 4 has its own days']);
    });
    it('nothing goes over, but a rig moves up: its days are fewer, and it is said', () => {
        const [b, c] = [rig(2, 2, 1, 96, 58), rig(3, 3, 2, 0, 0)];
        for (const q of [{ days: 0 }, { days: 50, from: '2027-01-24T05:00:00Z' }]) expect(whyWords(r1, { ...q, step: 1, price, rigs: [b, c] }, c)).toMatchObject({ title: 'Why 38 days less?', rows: [['Rig 2 has its own days', '96 days at ₹179 are, at ₹299', '58 days']] });
    });
    it('one price for all, or nothing changes: nothing to explain', () => {
        const t = rig(1, 1, 1, 96, 96, 96);
        expect(whyWords(r2, { days: 96, step: 2, price: null, rigs: [t] }, t)).toBe(null);
        const u = rig(5, 5, 4, 5, 5, 96);
        expect(whyWords({ id: 'r6', name: 'Rig 6' }, { days: 96, step: 6, price, rigs: [u] }, u)).toBe(null);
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
