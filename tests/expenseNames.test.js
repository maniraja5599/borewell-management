// Expense names and pictures (features/cash/expenseArt.js, expenseNames.js), 24 Dec 2026.
import { describe, it, expect } from 'vitest';
import { GROUPS, NAMES, PICTURES, STARTERS, AGENT_STARTERS, artOf, guess, isAuto, isUpkeep, personIn, sameName, typoOf } from '../src/features/cash/expenseArt.js';
import { exactName, findNames, groupedNames, nameList, sameAsBefore, topNames, usualNames } from '../src/features/cash/expenseNames.js';
import { groupOf } from '../src/features/money/moneyMath.js';
import { mostPaidFirst } from '../src/features/workers/staffMoneyPick.js';
import { has3d, svg3d } from '../src/ui/icons3d.js';

const TODAY = '2026-12-24';
let n = 0;
const ex = (category, amount, date = TODAY, more = {}) => ({ id: `e${++n}`, type: 'expense', category, categoryLabel: more.label || category, amount, paidBy: 'cash', date, holderId: 'u-m', ...more });
const list = (o = {}) => nameList({ today: TODAY, meId: 'u-m', ...o });

describe('the names we have ready', () => {
    it('every name has its own key and a picture that exists; no diesel (it has its own form)', () => {
        expect(new Set(NAMES.map((x) => x.key)).size).toBe(NAMES.length);
        for (const x of NAMES) { expect(has3d(x.ic), `${x.label}: ${x.ic}`).toBe(true); expect(svg3d(x.ic, 30)).toContain('<svg'); expect(isAuto(x.key), x.key).toBe(false); }
        for (const k of [...STARTERS, ...AGENT_STARTERS]) expect(NAMES.some((x) => x.key === k), k).toBe(true);
        expect(GROUPS.map((g) => g.key)).toEqual(['food', 'rig', 'compressor', 'vehicle', 'site', 'office']);
        expect(new Set(PICTURES.map((p) => p.ic)).size).toBe(PICTURES.length);
    });
    it('no word means two things', () => {
        const seen = new Map();
        for (const x of NAMES) for (const w of [x.label, ...x.words].map((s) => s.toLowerCase())) { expect(seen.has(w) && seen.get(w) !== x.key ? `${w}: ${seen.get(w)} and ${x.key}` : '').toBe(''); seen.set(w, x.key); }
    });
    it('what people type: English, Tanglish, one wrong letter', () => {
        const is = (t, key) => expect(guess(t)?.key, t).toBe(key);
        is('Saapadu', 'food'); is('coffee', 'tea'); is('Panchar', 'puncture'); is('lorry puncture', 'puncture'); is('bike petrol', 'bike'); is('Weldng', 'welding');
        is('cylinder', 'gas'); is('compressor oil change', 'compressor_oil'); is('Hydraulic hose', 'hose'); is('EB bill', 'current_bill'); is('genset', 'generator'); is('tanker water', 'water_tanker');
        expect(guess('zzz')).toBe(null); expect(guess('')).toBe(null);
        expect(typoOf('weldng').key).toBe('welding'); expect(typoOf('welding')).toBe(null); expect(typoOf('tee')).toBe(null);
        expect(sameName(' Meals. ').key).toBe('food'); expect(sameName('meals for crew')).toBe(null);
    });
    it('picture of an entry: chosen, known, from us, guessed, or none (its first letter)', () => {
        expect(artOf({ key: 'food', ic: 'x-tea' })).toBe('x-tea'); expect(artOf({ key: 'food', label: 'Mess' })).toBe('utensils');
        expect(artOf({ key: 'xx', label: 'Zumba' }, { zumba: 'x-rope' })).toBe('x-rope'); expect(artOf({ key: 'xx', label: 'Zumba' })).toBe('');
        expect(artOf({ key: 'casing_pipes' })).toBe('cylinder'); expect(artOf({ key: 'other', label: 'Other' })).toBe('x-more'); expect(artOf()).toBe('');
    });
    it('is it a person? A staff name or a staff word; never a known expense', () => {
        const staff = [{ id: 'w1', name: 'Kumar' }, { id: 'w2', name: 'Ravi Kumar' }, { id: 'w3', name: 'Al' }];
        expect(personIn('Helper ravi kumar', staff).worker.id).toBe('w2'); expect(personIn('kumar', staff).worker.id).toBe('w1');
        expect(personIn('Driver advance', staff).word).toBeTruthy(); expect(personIn('al', staff)).toBe(null); expect(personIn('Tea', staff)).toBe(null); expect(personIn('Kumaran stores', staff)).toBe(null);
    });
    it('Money: rig, compressor and vehicle upkeep = Service and spares', () => {
        for (const k of ['hose', 'compressor_oil', 'puncture', 'vehicle_service', 'spares', 'service']) expect(isUpkeep(k), k).toBe(true);
        for (const k of ['food', 'tea', 'toll', 'room', 'other']) expect(isUpkeep(k), k).toBe(false);
        expect(groupOf(ex('hose', 100))).toBe('service'); expect(groupOf(ex('tea', 100))).not.toBe('service');
    });
});

describe('the names one person sees', () => {
    it('own names come from the list and from entries; an automatic one never', () => {
        const l = list({ saved: [{ key: 'food', label: 'Mess' }, { label: 'Sand bags', ic: 'x-cement' }, { key: 'toll', label: 'Toll', off: true }, null, { label: '' }],
            entries: [ex('zumba', 50, TODAY, { label: 'Zumba', ic: 'x-rope' }), ex('casing_pipes', 9000), ex('spares', 1, TODAY, { deleted: true }), null] });
        const by = (k) => l.find((x) => x.key === k);
        expect(by('food')).toMatchObject({ label: 'Mess', own: false, ic: 'utensils' }); expect(by('sand_bags')).toMatchObject({ own: true, group: 'own', ic: 'x-cement' });
        expect(by('toll').off).toBe(true); expect(by('zumba')).toMatchObject({ own: true, ic: 'x-rope', month: 1 }); expect(by('casing_pipes')).toBeUndefined(); expect(by('spares').month).toBe(0);
    });
    it('their own "Cylinder" of before hides our unused Gas cylinder, not a used one', () => {
        const mine = [{ key: 'cylinder', label: 'cylinder' }];
        expect(list({ saved: mine }).some((x) => x.key === 'gas')).toBe(false);
        expect(list({ saved: mine, entries: [ex('gas', 900)] }).some((x) => x.key === 'gas')).toBe(true);
    });
    it('money to staff: who is given money most often comes first, the others keep their order', () => {
        const people = ['a', 'b', 'c', 'd'].map((id) => ({ id }));
        const cash = [{ type: 'advance', workerId: 'c', date: '2026-12-20' }, { type: 'wage', workerId: 'c', date: '2026-12-21' }, { type: 'advance', workerId: 'd', date: '2026-12-21' },
            { type: 'advance', workerId: 'b', date: '2026-08-01' }, { type: 'advance', workerId: 'b', date: '2026-12-01', deleted: true }];
        expect(mostPaidFirst(people, cash, new Date('2026-12-24T10:00:00Z')).map((p) => p.id)).toEqual(['c', 'd', 'a', 'b']);
    });
    it('first page: most used first, then the usual ones; "Other" and names taken off never', () => {
        expect(topNames(list(), 7).map((x) => x.key)).toEqual(STARTERS.slice(0, 7));
        const l = list({ saved: [{ key: 'tea', label: 'Tea', off: true }], entries: [ex('toll', 60), ex('toll', 60), ex('hose', 700), ex('other', 1), ex('other', 1), ex('other', 1), ex('tea', 10)] });
        expect(topNames(l, 5).map((x) => x.key)).toEqual(['toll', 'hose', 'food', 'water', 'puncture']);
        expect(topNames(l, 3, AGENT_STARTERS)).toHaveLength(3);
        // a new business: what most businesses use comes first, unknown names are left out
        expect(topNames(list(), 3, usualNames(['toll', 'zumba', 'food']))).toMatchObject([{ key: 'toll' }, { key: 'food' }, { key: 'tea' }]);
        expect(usualNames(null)).toEqual(STARTERS);
        const g = groupedNames(l, GROUPS);
        expect(g[0].label).toBe('You use these most');
        const all = g.flatMap((x) => x.names.map((n) => n.key));
        expect(new Set(all).size).toBe(all.length); // every name once
        expect(all.length).toBe(l.filter((n) => !n.off).length);
    });
    it('typing: the beginning of any word, best first; one wrong letter offers the right name', () => {
        const l = list(); const f = (t) => findNames(l, t).map((x) => x.key);
        expect(f('oil')).toEqual(expect.arrayContaining(['hydraulic_oil', 'engine_oil', 'compressor_oil'])); expect(f('te')[0]).toBe('tea'); expect(f('saap')).toEqual(['food']);
        expect(f('weldng')).toEqual(['welding']); expect(f('')).toEqual([]); expect(f('qqqqq')).toEqual([]);
        expect(exactName(l, 'MEALS').key).toBe('food'); expect(exactName(l, 'meal plan')).toBe(null);
    });
    it('same as before: same name and amount twice in 30 days, by this person', () => {
        const es = [ex('tea', 120, '2026-12-23'), ex('tea', 120, '2026-12-22'), ex('food', 500, '2026-12-23'), ex('food', 450, '2026-12-22'), ex('water', 60, '2026-10-01'), ex('water', 60, '2026-10-02'), ex('toll', 90, '2026-12-20', { holderId: 'x' }), ex('toll', 90, '2026-12-21', { holderId: 'x' })];
        const r = sameAsBefore(es, list({ entries: es }), { meId: 'u-m', today: TODAY });
        expect(r.map((x) => [x.key, x.amount])).toEqual([['tea', 120]]);
    });
    it('10,000 entries: still quick', () => {
        const many = Array.from({ length: 10000 }, (_, i) => ex(NAMES[i % NAMES.length].key, 100 + (i % 7), `2026-12-${String(1 + (i % 24)).padStart(2, '0')}`));
        const t = Date.now(); const l = list({ entries: many }); topNames(l, 7); sameAsBefore(many, l, { meId: 'u-m', today: TODAY });
        expect(Date.now() - t).toBeLessThan(600);
    });
});
