// What Chittu does while they chat (owner, 30 Dec 2026: "walks up and down with its tail and thinks, laughs, eats, all of it like a
// real bird"). Pure (tests/acts.test.js). The movements themselves are the moods of bird3d.js; here is only which one, and when.

/** Sums are written in its note book; for the rest it thinks, turned to the thing beside it (askProps.js). It walks when nobody asks. */
const SUMS = new Set(['summary', 'profit', 'average', 'compare', 'why', 'spent', 'got', 'due', 'salary', 'price', 'cash', 'rates', 'value', 'bestmonth', 'spendmonths', 'discount', 'bought', 'balance', 'given', 'days']);
export const busyAct = (id) => (SUMS.has(id) ? 'write' : 'think');

/** The feeling of an answer: the same one is not shown twice in a row. n = how many answers so far. */
const FEEL = { money: ['clap', 'money'], happy: ['happy', 'clap'], worry: ['no', 'worry'], hello: ['hello'] };
const FUN = new Set(['thanks', 'hello', 'whoru', 'about']);
const OWN = { water: 'drink', drink: 'drink' };
export function feelAct(mood, id = '', n = 0) {
    if (FUN.has(id) && !['sorry', 'worry'].includes(mood)) return n % 2 ? 'hello' : 'laugh';
    if (OWN[id] && mood !== 'sorry' && mood !== 'worry') return OWN[id];
    const l = FEEL[mood]; return l ? l[n % l.length] : mood || 'talk';
}

/** Nobody asks anything: now and then one small thing, as a bird does. [what, how long in ms] */
export const IDLE = [['preen', 4500], ['pace', 8400], ['stretch', 4700], ['eat', 4100], ['drink', 3900]];
export const IDLE_EVERY = 6500;
export const idleAct = (n) => IDLE[n % IDLE.length];
