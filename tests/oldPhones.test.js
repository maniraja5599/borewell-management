import { describe, it, expect } from 'vitest';
import { teachOldPhones } from '../src/platform/oldPhones.js';

// A window of an old Chrome: the real classes without the newer commands.
function oldWindow() {
    class A extends Array {} class S extends String {}
    for (const n of ['at', 'findLast']) Object.defineProperty(A.prototype, n, { value: undefined, configurable: true, writable: true });
    for (const n of ['at', 'replaceAll']) Object.defineProperty(S.prototype, n, { value: undefined, configurable: true, writable: true });
    return { Array: A, String: S, Object: {} };
}

describe('an old Chrome', () => {
    const w = oldWindow(); teachOldPhones(w);
    const list = w.Array.from([1, 2, 3]);
    it('at counts from the end too', () => {
        expect([list.at(-1), list.at(0), list.at(), list.at(-4), list.at(3)]).toEqual([3, 1, 1, undefined, undefined]);
        expect(new w.String('abc').at(-1)).toBe('c');
    });
    it('findLast, hasOwn, replaceAll and structuredClone answer like the real ones', () => {
        expect(list.findLast((x) => x < 3)).toBe(2);
        expect(w.Object.hasOwn({ a: 1 }, 'a')).toBe(true);
        expect(w.Object.hasOwn({ a: 1 }, 'toString')).toBe(false);
        expect(new w.String('a.b.c').replaceAll('.', '$&')).toBe('a$&b$&c');
        expect(new w.String('aXbX').replaceAll('X', (m) => m.toLowerCase())).toBe('axbx');
        const o = { a: [1, { b: 2 }] }; const c = w.structuredClone(o);
        expect(c).toEqual(o); expect(c.a[1]).not.toBe(o.a[1]); expect(w.structuredClone(undefined)).toBe(undefined);
    });
    it('a newer phone keeps its own', () => {
        const own = Array.prototype.at; teachOldPhones();
        expect(Array.prototype.at).toBe(own);
    });
});
