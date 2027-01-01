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
/** … and the naughty ones (owner, 31 Dec 2026: "more mischief while it sits on top"). */
export const NAUGHTY = [['peek', 5900], ['slip', 5600], ['chase', 6100], ['sneeze', 4300], ['knock', 5600], ['rasp', 4200], ['groove', 5500], ['toss', 5400], ['stand', 5300], ['doze', 5800]];
/** These happen on the edge of the card: it steps up there first, and what goes below the edge is not seen. */
export const ON_EDGE = new Set(['pace', 'peek', 'slip', 'chase', 'knock', 'groove', 'stand']);
/** Tapped: each time another one. */
export const TAPPED = [['tickle', 2400], ['happy', 2100], ['rasp', 4200], ['sneeze', 4300], ['laugh', 2600], ['stand', 5300]];
export const REST_MS = 2600; // it stands still this long between two of them
/** Which one comes next: all of a list once, in any order, before one comes again, and never the same twice in a row. */
export function bagOf(list, rnd = Math.random) {
    let left = []; let last = null;
    return () => {
        if (!left.length) left = [...list];
        const can = left.filter((x) => x !== last); const x = (can.length ? can : left)[Math.floor(rnd() * (can.length || left.length))];
        left.splice(left.indexOf(x), 1); last = x; return x;
    };
}
/** At rest: two naughty ones, then one quiet one. */
export function idleBag(rnd = Math.random) { const calm = bagOf(IDLE, rnd); const bad = bagOf(NAUGHTY, rnd); let n = Math.floor(rnd() * 3); return () => (n++ % 3 === 2 ? calm() : bad()); }
