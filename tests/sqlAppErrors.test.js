// App errors for the super admin (supabase/drillrig/0049) on real Postgres (PGlite).
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const [ADM, OWN, STAFF, QUIET, ALONE] = Array.from({ length: 5 }, (_, i) => `00000000-0000-4000-8000-0000000000c${i}`);
let db; const co = {};
const rows = async (s, p) => (await db.query(s, p)).rows;
const as = (u) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u || '']);
const rpc = async (n, a = '', p = []) => Object.values((await rows(`select public.${n}(${a}) r`, p))[0])[0];
const day = (n) => new Date(Date.now() + 330 * 60000 + n * 864e5).toISOString().slice(0, 10);

beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
        create role anon; create role authenticated; create role service_role; create schema auth;
        create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(), raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
        create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid, created_at timestamptz default now(), updated_at timestamptz default now(), refreshed_at timestamp, user_agent text);
        create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
        create schema net; create table net.calls (id serial, body jsonb);
        create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns bigint language sql as $$ insert into net.calls (body) values (body) returning id $$;`);
    for (const [i, u] of [ADM, OWN, STAFF, QUIET, ALONE].entries()) await db.query(`insert into auth.users (id, email) values ($1, $2)`, [u, `n${i}@gmail.com`]);
    for (const f of readdirSync(dir).filter((x) => /^00\d\d_.*\.sql$/.test(x) && !/^(0002|0036)/.test(x)).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
    await db.exec(readFileSync(new URL('0049_app_errors.sql', dir), 'utf8')); // safe to run again
    await db.query(`insert into drillrig.admin (user_id) values ($1)`, [ADM]);
    for (const u of [ADM, OWN, QUIET]) { await as(u); co[u] = (await rows(`select * from public.drillrig_my_company('Biz', 'RB')`))[0].company_id; }
    await db.query(`insert into drillrig.member (company_id, user_id, role) values ($1, $2, 'manager')`, [co[OWN], STAFF]);
    for (const u of [ADM, OWN, STAFF]) await db.query(`insert into drillrig.usage_day (user_id, day) values ($1, $2)`, [u, day(0)]);
}, 120000);

const log = async (u, list) => { await as(u); await rows('select public.drillrig_app_error($1::jsonb)', [JSON.stringify(list)]); };
const list = async () => { await as(ADM); return rpc('drillrig_admin_errors'); };
const err = (message, x = {}) => ({ message, place: 'main-p9ux88Y2.js:1:5', page: 'home', version: '2.111.0', os: 'android', times: 1, ...x });

describe('0049 app errors', () => {
    it('not signed in, wrong shapes and empty text: nothing kept, no error', async () => {
        await log(null, [err('a')]); await log(OWN, { a: 1 }); await log(OWN, [1, null, 'x', {}, err('  ')]);
        expect(await list()).toEqual([]);
    });
    it('only the super admin reads or clears; nobody reads the table', async () => {
        await as(OWN);
        for (const q of ['drillrig_admin_errors()', `drillrig_admin_error_fixed('')`]) await expect(rows(`select public.${q}`)).rejects.toThrow();
        await db.exec('set role authenticated'); await expect(rows('select * from drillrig.app_error')).rejects.toThrow(/permission/); await db.exec('reset role');
        await db.exec('set role anon'); await expect(rows(`select public.drillrig_app_error('[]')`)).rejects.toThrow(/permission/); await db.exec('reset role');
    });
    it('one line per error over people and versions; numbers and mails are taken out here too', async () => {
        await log(OWN, [err('boom 9842700001 a@b.in', { times: 3 })]);
        await log(STAFF, [err('boom 9842700001 a@b.in', { place: 'main-ABCDEF12.js:1:9', version: '2.112.0', os: 'ios' })]);
        const [x, ...more] = await list();
        expect(more).toEqual([]);
        expect(x).toMatchObject({ message: 'boom # #', people: 2, times: 4, version: '2.112.0', os: ['android', 'ios'], place: 'main-ABCDEF12.js:1:9' });
        expect(x.who.map((w) => w.name)).toEqual(['Biz', 'Biz']);
    });
    it('Fixed takes it off; the same error later is listed again', async () => {
        const [x] = await list();
        expect(await rpc('drillrig_admin_error_fixed', '$1', [x.sig])).toBe(2);
        expect(await list()).toEqual([]);
        await log(OWN, [err('boom 1')]);
        expect(await list()).toHaveLength(1);
    });
    it('a flood: 10 in one call, 40 per person, huge text and counts are cut', async () => {
        await as(ADM); await rpc('drillrig_admin_error_fixed', `''`);
        await log(OWN, Array.from({ length: 30 }, (_, i) => err(`e${i}x`)));
        expect(await list()).toHaveLength(10);
        for (let k = 0; k < 6; k += 1) await log(OWN, Array.from({ length: 10 }, (_, i) => err(`k${k}x${i}x`)));
        expect(await list()).toHaveLength(40);
        await log(QUIET, [err('z'.repeat(5000), { place: 'p'.repeat(900), page: 'q'.repeat(900), version: 'v'.repeat(90), os: 'o'.repeat(90), times: 'abc' })]);
        expect((await list()).find((x) => x.message.startsWith('zz')).message).toHaveLength(240);
    });
    it('older than 60 days goes', async () => {
        await db.exec(`update drillrig.app_error set last_at = now() - interval '61 days'`);
        await log(OWN, [err('fresh')]);
        expect((await list()).map((x) => x.message)).toEqual(['fresh']);
    });
});
