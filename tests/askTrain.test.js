import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { understandAll } from '../src/features/ask/askMath.js';
import { SAYINGS, suggest } from '../src/features/ask/askSuggest.js';
const P = (name, kind, place = '') => ({ name, kind, place, id: `${kind}-${name}` });
const know = {
    today: '2026-12-29', rigs: [{ id: 'a', name: 'Rig 1' }, { id: 'b', name: 'Rig 2' }], places: ['Attur', 'Rasipuram', 'Namakkal', 'Salem'].map((name) => ({ name })), kinds: ['Spares', 'Food', 'Bike', 'Service'].map((name) => ({ name })),
    people: [P('Murugan', 'customer', 'Attur'), P('Ravi Kumar', 'customer', 'Salem'), P('Muthusamy', 'customer', 'Rasipuram'), P('Selvam', 'staff', 'Rig 1'), P('Kannan', 'staff', 'Rig 2'), P('Lakshmi Traders', 'dealer', 'Namakkal')]
};
const idsOf = (q, more = {}) => understandAll(q, { ...know, ...more }).map((u) => (u.sure ? u.id : '?'));
describe('every sentence that is offered while typing', () => {
    for (const [id, list] of Object.entries(SAYINGS)) it(id, () => { for (const q of list.flat()) expect([q, idsOf(q)]).toEqual([q, [id]]); });
});
describe('the big exam (scripts/ask-exam.mjs)', () => {
    it('4,000 made questions: hardly one is answered wrong without saying so', () => {
        const out = execFileSync(process.execPath, ['scripts/ask-exam.mjs', '4000'], { encoding: 'utf8' });
        const [, right, wrong] = out.match(/right \d+ \(([\d.]+)%\).*wrong \d+ \(([\d.]+)%\)/).map(Number);
        expect(right, out).toBeGreaterThan(97.5); expect(wrong, out).toBeLessThan(0.4);
    }, 30000);
    it('the questions it was taught with (scripts/ask-questions.tsv)', () => {
        const rows = readFileSync(new URL('../scripts/ask-questions.tsv', import.meta.url), 'utf8').trim().split('\n').map((l) => l.split('\t'));
        const n = { right: 0, back: 0, wrong: 0 };
        for (const [, id, q] of rows) { const got = idsOf(q); if (id === 'none' ? got[0] === '?' : got.includes(id)) n.right++; else if (got.every((x) => x === '?')) n.back++; else n.wrong++; }
        expect(rows.length).toBeGreaterThan(1500); expect(n.right / rows.length).toBeGreaterThan(0.95); expect(n.wrong / rows.length).toBeLessThan(0.02);
    }, 30000);
    it('what is not its business is not answered with a number', () => { for (const q of ['who won the match', 'what is the gold rate today', 'oru joke sollu', 'இன்னைக்கு மழை வருமா', 'set an alarm for 6']) expect([q, idsOf(q)]).toEqual([q, ['?']]); });
    it('small words that look like another: "net" is not "nethu", "boss" is not "pochu"', () => {
        const u = (q) => understandAll(q, know)[0];
        expect(u('net profit last month').period.from).toBe('2026-11-01');
        expect(u('rig 2 october evlo bore')).toMatchObject({ rig: { id: 'b' }, period: { from: '2026-10-01', to: '2026-10-31' } });
        expect(u('from 5 to 12 december collection').period).toMatchObject({ from: '2026-12-05', to: '2026-12-12' });
        expect(u('5 to 12 december pipe evlo pochu')).toMatchObject({ pipe: '', period: { from: '2026-12-05' } });
        expect(u('சேலத்துல பாக்கி எவ்வளவு')).toMatchObject({ id: 'due', people: [], places: [{ name: 'Salem' }] });
        expect(u('தண்ணி வராத போர் எத்தனை').period).toBe(null);
    });
});
