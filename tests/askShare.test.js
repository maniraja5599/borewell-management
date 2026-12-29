// What Chittu learns for everybody: supabase/drillrig/0088_ask_words.sql on real Postgres (PGlite), and what a phone sends.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { isName, oneWord } from '../src/features/ask/askShare.js';

const U = [1, 2, 3, 4, 5].map((n) => `00000000-0000-4000-8000-00000000000${n}`); const C = U.map((u) => u.replace('-8000-', '-9000-'));
let db;
const as = (u) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u]);
const teach = async (u, w, id) => { await as(u); await db.query('select public.drillrig_ask_teach($1,$2)', [w, id]); };
const words = async () => (await db.query('select public.drillrig_ask_words() r')).rows[0].r;
beforeAll(async () => {
    db = new PGlite();
    await db.exec(`create role anon; create role authenticated; create schema auth; create schema drillrig;
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      create table drillrig.company (id uuid primary key); create table drillrig.member (company_id uuid, user_id uuid, status text, created_at timestamptz default now());`);
    const sql = readFileSync(new URL('../supabase/drillrig/0088_ask_words.sql', import.meta.url), 'utf8');
    await db.exec(sql); await db.exec(sql); // safe to run again
    for (let i = 0; i < 4; i++) { await db.query('insert into drillrig.company values($1)', [C[i]]); await db.query(`insert into drillrig.member values($1,$2,'active')`, [C[i], U[i]]); }
    await db.query(`insert into drillrig.member values($1,$2,'active')`, [C[0], U[4]]); // a second person of the first business
}, 60000);
describe('0088 words for everybody', () => {
    it('three businesses, one meaning: everybody gets it; one business with two people is one voice', async () => {
        await teach(U[0], 'nilupai', 'due'); await teach(U[4], 'nilupai', 'due'); await teach(U[1], 'nilupai', 'due');
        expect(await words()).toEqual([]);
        await teach(U[2], 'nilupai', 'due');
        expect(await words()).toEqual([{ w: 'nilupai', id: 'due' }]);
    });
    it('one business says something else: it is taken back from everybody', async () => {
        await teach(U[3], 'nilupai', 'topay');
        expect(await words()).toEqual([]);
        await teach(U[3], 'nilupai', 'due');
        expect(await words()).toHaveLength(1);
    });
    it('nothing but a word goes in; not signed in: nothing in, nothing out', async () => {
        for (const w of ['Murugan 98', '9876543210', 'a b', 'abc', 'x'.repeat(30), null]) await teach(U[0], w, 'due');
        await teach(U[0], 'pudusol', 'drop table'); await teach('', 'pudusol', 'due');
        expect((await db.query('select distinct word from drillrig.ask_word')).rows).toEqual([{ word: 'nilupai' }]);
        expect(await words()).toEqual([]);
        expect((await db.query(`select has_function_privilege('anon','public.drillrig_ask_words()','execute') a, has_table_privilege('authenticated','drillrig.ask_word','select') t`)).rows[0]).toEqual({ a: false, t: false });
    });
    it('30 words a day from one business, not more', async () => {
        for (let i = 0; i < 40; i++) await teach(U[1], `sol${String.fromCharCode(97 + i % 26)}${String.fromCharCode(97 + Math.floor(i / 26))}x`, 'due');
        expect((await db.query('select count(*)::int n from drillrig.ask_word where company_id=$1', [C[1]])).rows[0].n).toBe(30);
    });
});
describe('what a phone may send', () => {
    it('only one unknown word, never a name', () => {
        expect(oneWord('நிலுபை')).toBe('nilupa');
        for (const x of ['', 'two words here', '98765', 'abc']) expect(oneWord(x)).toBe('');
        const know = { people: [{ name: 'Murugan K', place: 'Paramathi' }], places: [{ name: 'Attur' }], rigs: [{ name: 'Bullet' }], kinds: [{ name: 'Welding' }] };
        for (const w of ['murukan', 'murukanuk', 'paramati', 'atur', 'pulet', 'veltin']) expect([w, isName(w, know)]).toEqual([w, true]);
        expect(isName('nilupa', know)).toBe(false);
    });
});
