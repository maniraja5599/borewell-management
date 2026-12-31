import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { GROUPS, SIDE_GROUPS, inGroups } from '../src/features/settings/menuGroups.js';
import { has3d } from '../src/ui/icons3d.js';

const menu = readFileSync('src/features/settings/menuTiles.js', 'utf8');
const made = [...menu.matchAll(/\bpage\('([a-z0-9-]+)', '([^']+)', /g)].map(([, ic, title]) => ({ ic, title }));

describe('Menu in groups (owner pick A, 31 Dec 2026)', () => {
    it('every page has its place once, and every name in the list is a page', () => {
        const names = GROUPS.flatMap(([, t]) => t);
        expect(new Set(names).size).toBe(names.length);
        expect(made.map((m) => m.title).sort()).toEqual([...names].sort());
        expect(SIDE_GROUPS.every((n) => GROUPS.some(([g]) => g === n))).toBe(true);
    });
    it('every page has its own picture', () => {
        for (const m of made) expect(has3d(m.ic), m.title).toBe(true);
        expect(new Set(made.map((m) => m.ic)).size).toBe(made.length - 1); // Rigs & vehicles and Rigs I hire: the same lorry
    });
    it('the order is the list\'s, an empty group is not there, something new goes last', () => {
        const g = inGroups([{ title: 'Support' }, { title: 'Join the testers' }, { title: 'Staff' }, { title: 'Bookings' }]);
        expect(g.map((x) => [x.name, x.pages.map((p) => p.title)])).toEqual([['Daily work', ['Bookings', 'Staff']], ['DrillRig', ['Support', 'Join the testers']]]);
        expect(inGroups([])).toEqual([]);
        expect(inGroups([{ title: 'Only new' }])).toEqual([{ name: 'DrillRig', pages: [{ title: 'Only new' }] }]);
    });
});
