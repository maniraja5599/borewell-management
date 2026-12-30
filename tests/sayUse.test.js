// How much Google says aloud: supabase/drillrig/0092_say_use.sql on real Postgres (PGlite). The stop comes before the free part ends.
import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const U = Array.from({ length: 4 }, (_, n) => `00000000-0000-4000-8000-00000000000${n + 1}`);
let db;
const take = async (u, n) => (await db.query('select drillrig.say_take($1, $2) r', [u, n])).rows[0].r;
beforeAll(async () => {
    db = new PGlite();
    await db.exec(`create role anon; create role authenticated; create schema auth; create schema drillrig; create table auth.users (id uuid primary key);
      create table drillrig.member (company_id uuid, user_id uuid, status text);`);
    const sql = readFileSync(new URL('../supabase/drillrig/0092_say_use.sql', import.meta.url), 'utf8');
    await db.exec(sql); await db.exec(sql); // safe to run again
    for (const [i, u] of U.entries()) { await db.query('insert into auth.users values($1)', [u]); if (i < 3) await db.query(`insert into drillrig.member values(gen_random_uuid(),$1,'active')`, [u]); }
}, 60000);
describe('0092 the free part of Google', () => {
    it('only a person of a business, and only a short text', async () => {
        expect([await take(U[3], 50), await take(null, 50)]).toEqual(['sign', 'sign']);
        expect([await take(U[0], 0), await take(U[0], 601), await take(U[0], null)]).toEqual(['none', 'none', 'none']);
        expect((await db.query('select count(*)::int n from drillrig.say_use')).rows[0].n).toBe(0);
    });
    it('60 answers or 9,000 letters a day for one person', async () => {
        const a = []; for (let i = 0; i < 62; i++) a.push(await take(U[0], 100));
        expect(a.filter((x) => x === 'ok')).toHaveLength(60); expect(a.at(-1)).toBe('full');
        const b = []; for (let i = 0; i < 25; i++) b.push(await take(U[1], 400));
        expect(b.filter((x) => x === 'ok')).toHaveLength(22); // 8,800: one more would be 9,200
        expect((await db.query('select n, letters from drillrig.say_use order by n desc')).rows).toEqual([{ n: 60, letters: 6000 }, { n: 22, letters: 8800 }]);
    });
    it('stops at 900,000 in a month, never at the 1,000,000 of Google; the month before does not count; old days go', async () => {
        const first = (await db.query(`select date_trunc('month', now() at time zone 'America/Los_Angeles')::date::text d`)).rows[0].d;
        await db.exec('delete from drillrig.say_use');
        await db.query(`insert into drillrig.say_use values ($1::date - 1, $2, 1, 800000), ($1::date - 200, $2, 1, 5)`, [first, U[2]]);
        expect(await take(U[2], 100)).toBe('ok');
        expect((await db.query(`select count(*)::int n from drillrig.say_use where day < $1::date - 100`, [first])).rows[0].n).toBe(0);
        await db.query(`insert into drillrig.say_use values ($1::date, $2, 1, 899850)`, [first, U[1]]);
        expect([await take(U[2], 51), await take(U[2], 50), await take(U[2], 1)]).toEqual(['full', 'ok', 'full']);
    });
    it('no phone can read it or count for itself', async () => {
        const r = (await db.query(`select has_table_privilege('authenticated','drillrig.say_use','select') t, has_table_privilege('anon','drillrig.say_use','insert') i, has_function_privilege('authenticated','drillrig.say_take(uuid,integer)','execute') f, has_function_privilege('anon','drillrig.say_take(uuid,integer)','execute') g`)).rows[0];
        expect(Object.values(r)).toEqual([false, false, false, false]);
    });
});
