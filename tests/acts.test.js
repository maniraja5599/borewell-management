// Which movement Chittu shows while they chat, and that the bird can do each of them (src/features/ask/acts.js, bird3d.js).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { IDLE, IDLE_EVERY, busyAct, feelAct, idleAct } from '../src/features/ask/acts.js';

const src = readFileSync(new URL('../src/features/ask/bird3d.js', import.meta.url), 'utf8');
const can = new Set([...src.slice(src.indexOf('const MOOD = {'), src.indexOf('const PART = {')).matchAll(/^ {2}(\w+): \(/gm)].map((m) => m[1]));
const MOODS = ['calm', 'happy', 'hello', 'listen', 'money', 'sorry', 'talk', 'think', 'worry', 'alert'];

describe('what Chittu does', () => {
    it('writes for a sum, thinks for the rest', () => { expect([busyAct('due'), busyAct('profit'), busyAct('diesel'), busyAct('')]).toEqual(['write', 'write', 'think', 'think']); });
    it('every movement is one the bird knows', () => {
        for (const m of ['write', 'pace', ...IDLE.map(([x]) => x)]) expect([m, can.has(m)]).toEqual([m, true]);
        for (const m of MOODS) for (const id of ['', 'thanks', 'water', 'due']) for (const n of [0, 1, 2]) { const a = feelAct(m, id, n); expect([m, a, can.has(a)]).toEqual([m, a, true]); }
    });
    it('money: claps, then shows the coin; nothing sad gets a laugh', () => {
        expect([feelAct('money', 'got', 0), feelAct('money', 'got', 1)]).toEqual(['clap', 'money']);
        for (const m of ['sorry', 'worry']) for (const id of ['', 'thanks', 'water', 'due']) for (const n of [0, 1]) expect(['happy', 'laugh', 'clap', 'drink']).not.toContain(feelAct(m, id, n));
        expect(feelAct('', '', 3)).toBe('talk');
    });
    it('at rest: a pause between two of them, except the walk, which is one round', () => { for (const [m, ms] of IDLE) if (m !== 'pace') expect(ms).toBeLessThan(IDLE_EVERY); expect(idleAct(7)).toEqual(IDLE[2]); });
});
