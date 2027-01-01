// Which movement Chittu shows while they chat, and that the bird can do each of them (src/features/ask/acts.js, bird3d.js).
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { IDLE, NAUGHTY, ON_EDGE, TAPPED, bagOf, busyAct, feelAct, idleBag } from '../src/features/ask/acts.js';

const src = readFileSync(new URL('../src/features/ask/bird3d.js', import.meta.url), 'utf8');
const can = new Set([...src.slice(src.indexOf('const MOOD = {'), src.indexOf('const PART = {')).matchAll(/^ {2}(\w+): \(/gm)].map((m) => m[1]));
const MOODS = ['calm', 'happy', 'hello', 'listen', 'money', 'sorry', 'talk', 'think', 'worry', 'alert'];

describe('what Chittu does', () => {
    it('the small one on top has every trick in every colour, each one something the bird can do', () => {
        const list = readFileSync(new URL('../src/features/ask/topTricks.js', import.meta.url), 'utf8').match(/TRICKS = (\[\[.*\]\]);/)[1]; const l = JSON.parse(list.replaceAll("'", '"'));
        expect(l.length).toBe(6);
        for (const [m, ms] of l) { expect([m, can.has(m), ms > 3000 && ms < 8000]).toEqual([m, true, true]); for (const k of ['amber', 'violet', 'dark', 'green', 'blue', 'teal']) expect([k, m, existsSync(new URL(`../src/features/ask/faces/play/${k}-${m}.webp`, import.meta.url))]).toEqual([k, m, true]); }
    });
    it('writes for a sum, thinks for the rest', () => { expect([busyAct('due'), busyAct('profit'), busyAct('diesel'), busyAct('')]).toEqual(['write', 'write', 'think', 'think']); });
    it('every movement is one the bird knows', () => {
        for (const m of ['write', ...[...IDLE, ...NAUGHTY, ...TAPPED].map(([x]) => x), ...ON_EDGE]) expect([m, can.has(m)]).toEqual([m, true]);
        for (const m of MOODS) for (const id of ['', 'thanks', 'water', 'due']) for (const n of [0, 1, 2]) { const a = feelAct(m, id, n); expect([m, a, can.has(a)]).toEqual([m, a, true]); }
    });
    it('money: claps, then shows the coin; nothing sad gets a laugh', () => {
        expect([feelAct('money', 'got', 0), feelAct('money', 'got', 1)]).toEqual(['clap', 'money']);
        for (const m of ['sorry', 'worry']) for (const id of ['', 'thanks', 'water', 'due']) for (const n of [0, 1]) expect(['happy', 'laugh', 'clap', 'drink']).not.toContain(feelAct(m, id, n));
        expect(feelAct('', '', 3)).toBe('talk');
    });
    it('at rest: every one comes before one comes again, never the same twice in a row', () => {
        let s = 7; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
        const next = bagOf(NAUGHTY, rnd); let last = null;
        for (let round = 0; round < 20; round++) { const l = NAUGHTY.map(() => next()); expect(new Set(l).size).toBe(NAUGHTY.length); expect(l[0]).not.toBe(last); last = l.at(-1); }
        expect(bagOf([IDLE[0]], rnd)()).toBe(IDLE[0]);
    });
    it('two naughty ones, then a quiet one', () => { const next = idleBag(() => 0); const l = Array.from({ length: 9 }, () => (NAUGHTY.includes(next()) ? 'n' : 'q')).join(''); expect(l).toBe('nnqnnqnnq'); });
});
