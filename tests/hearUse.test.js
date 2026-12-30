// How often a question may be written down by Google: supabase/drillrig/0089_hear_use.sql on real Postgres (PGlite).
import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const U = Array.from({ length: 9 }, (_, n) => `00000000-0000-4000-8000-00000000000${n + 1}`);
let db;
const take = async (u) => (await db.query('select drillrig.hear_take($1) r', [u])).rows[0].r;
beforeAll(async () => {
    db = new PGlite();
    await db.exec(`create role anon; create role authenticated; create schema auth; create schema drillrig; create table auth.users (id uuid primary key);
      create table drillrig.member (company_id uuid, user_id uuid, status text);`);
    const sql = readFileSync(new URL('../supabase/drillrig/0089_hear_use.sql', import.meta.url), 'utf8');
    await db.exec(sql); await db.exec(sql); // safe to run again
    for (const [i, u] of U.entries()) { await db.query('insert into auth.users values($1)', [u]); if (i < 8) await db.query(`insert into drillrig.member values(gen_random_uuid(),$1,'active')`, [u]); }
}, 60000);
describe('0089 the day limit', () => {
    it('only a person of a business; 40 a day each', async () => {
        expect([await take(U[8]), await take(null)]).toEqual(['sign', 'sign']);
        const got = []; for (let i = 0; i < 42; i++) got.push(await take(U[0]));
        expect(got.filter((x) => x === 'ok')).toHaveLength(40); expect(got.slice(40)).toEqual(['full', 'full']);
        expect((await db.query('select n from drillrig.hear_use')).rows).toEqual([{ n: 40 }]);
    });
    it('290 a day for the whole app, below the 300 of Google; a new day starts again, old days go', async () => {
        let ok = 40; for (const u of U.slice(1, 8)) for (let i = 0; i < 40; i++) if (await take(u) === 'ok') ok++;
        expect(ok).toBe(290); expect(await take(U[7])).toBe('full');
        await db.query(`update drillrig.hear_use set day = day - 100 where user_id = $1`, [U[0]]); await db.query('update drillrig.hear_use set day = day - 1 where user_id <> $1', [U[0]]);
        expect(await take(U[0])).toBe('ok'); expect((await db.query('select count(*)::int n from drillrig.hear_use')).rows[0].n).toBe(8);
    });
    it('no phone can read it or count for itself', async () => {
        const r = (await db.query(`select has_table_privilege('authenticated','drillrig.hear_use','select') t, has_table_privilege('anon','drillrig.hear_use','insert') i, has_function_privilege('authenticated','drillrig.hear_take(uuid)','execute') f, has_function_privilege('anon','drillrig.hear_take(uuid)','execute') g`)).rows[0];
        expect(Object.values(r)).toEqual([false, false, false, false]);
    });
});
