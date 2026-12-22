// Usage page (supabase/drillrig/0040) on real Postgres (PGlite), and the counting on the phone.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { addUse, toSend, afterSent, indiaDay } from '../src/cloud/usage.js';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const [ADM, A, B, C, TEST] = ['a1', 'a2', 'a3', 'a4', 'a5'].map((n) => `00000000-0000-4000-8000-0000000000${n}`);
let db; const co = {};
const as = (u) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u]);
const rows = async (s, p) => (await db.query(s, p)).rows;
const rpc = async (n, a = '', p = []) => Object.values((await rows(`select public.${n}(${a}) r`, p))[0])[0];
const today = () => indiaDay(Date.now());
const back = (n) => indiaDay(Date.now() - n * 864e5);
const used = async (u, day, min, opens) => { await as(u); await rpc('drillrig_used', '$1,$2,$3', [day, min, opens]); };
const usage = async () => { await as(ADM); const d = await rpc('drillrig_admin_usage'); return { ...d, by: Object.fromEntries(d.people.map((p) => [p.user_id, p])) }; };

beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
        create role anon; create role authenticated; create role service_role;
        create schema auth;
        create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(),
            raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
        create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid, created_at timestamptz default now(),
            updated_at timestamptz default now(), refreshed_at timestamp, user_agent text);
        create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
        create schema net; create table net.calls (id serial, body jsonb);
        create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns bigint language sql as $$ insert into net.calls (body) values (body) returning id $$;
    `);
    for (const [i, u] of [ADM, A, B, C, TEST].entries()) await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, '{"full_name":"Raju Kumar"}')`, [u, `u${i}@gmail.com`]);
    for (const f of readdirSync(dir).filter((x) => /^00\d\d_.*\.sql$/.test(x) && !/^(0002|0036)/.test(x)).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
    await db.exec(readFileSync(new URL('0040_usage.sql', dir), 'utf8')); // safe to run again
    await db.exec(`insert into drillrig.admin (user_id) values ('${ADM}')`);
    for (const u of [ADM, A, B, C]) { await as(u); co[u] = (await rows(`select * from public.drillrig_my_company('Biz', 'RB')`))[0].company_id; }
    await db.query(`insert into drillrig.member (company_id, user_id, role) values ($1, $2, 'manager')`, [co[ADM], TEST]);
    await as(A);
    await rpc('drillrig_push', '$1,$2::jsonb', [co[A], JSON.stringify(['B1', 'B2'].map((id) => ({ kind: 'bill', id, data: { id, billNo: id, snapshot: { grandTotal: 100 } } })))]);
    // C joined 20 days ago and never came back
    await db.query(`update auth.users set created_at = now() - interval '20 days', last_sign_in_at = now() - interval '20 days' where id = any($1::uuid[])`, [[C, B]]);
    await db.query(`update auth.users set last_sign_in_at = now() - interval '2 days' where id = $1`, [B]);
    await db.query(`delete from drillrig.activity where actor = any($1::uuid[])`, [[C, B]]);
}, 120000);

describe('0040 usage', () => {
    it('adds minutes and opens to the India day; a week back at most, never the future', async () => {
        await used(A, today(), 10, 1); await used(A, today(), 5, 1);
        await used(A, back(3), 40, 2);
        await used(A, back(9), 99, 1); await used(A, back(-1), 99, 1); await used(A, today(), -5, 0);
        await used('', today(), 5, 1);
        expect(await rows(`select day::text, minutes, opens from drillrig.usage_day order by day`)).toEqual([{ day: back(3), minutes: 40, opens: 2 }, { day: today(), minutes: 15, opens: 2 }]);
    });
    it('caps a wrong phone at one full day', async () => {
        await used(B, back(2), 5000, 5000);
        expect(await rows(`select minutes, opens from drillrig.usage_day where user_id = $1`, [B])).toEqual([{ minutes: 1440, opens: 100 }]);
        await db.query(`update drillrig.usage_day set minutes = 20, opens = 1 where user_id = $1`, [B]);
    });
    it('admin sees everyone but the admin test business', async () => {
        const d = await usage();
        expect(Object.keys(d.by).sort()).toEqual([A, B, C].sort());
        expect(d.by[A]).toMatchObject({ today: true, min1: 15, min7: 55, opens1: 2, bills1: 2, bills7: 2, bills: 2, role: 'owner', business: 'Biz' });
        expect(d.by[A].days7).toBe(2);
        expect(d.by[B]).toMatchObject({ today: false, min1: 0, min7: 20, bills: 0, days30: 2 });
        expect(d.by[C]).toMatchObject({ today: false, days7: 0, days30: 1 });
        expect(Date.now() - Date.parse(d.by[C].last_at)).toBeGreaterThan(19 * 864e5);
        expect(d.daily).toHaveLength(14);
        expect(d.daily.at(-1)).toEqual({ d: today(), came: 1, new: 1 });
        expect(d.since).toBe(back(3));
    });
    it('one person, 14 days', async () => {
        await as(ADM);
        const p = await rpc('drillrig_admin_usage_person', '$1', [A]);
        expect(p).toHaveLength(14);
        expect(p.at(-1)).toEqual({ d: today(), came: true, minutes: 15, opens: 2, bills: 2 });
        expect(p.at(-4)).toMatchObject({ minutes: 40, came: true });
        expect(p.at(-2)).toMatchObject({ minutes: 0, came: false });
    });
    it('only the super admin reads it; nobody reads the table', async () => {
        await as(A);
        await expect(rpc('drillrig_admin_usage')).rejects.toThrow(/not an admin/);
        await expect(rpc('drillrig_admin_usage_person', '$1', [B])).rejects.toThrow(/not an admin/);
        const can = await rows(`select has_function_privilege('anon', 'public.drillrig_admin_usage()', 'execute') a, has_function_privilege('anon', 'public.drillrig_used(date,integer,integer)', 'execute') b,
            has_function_privilege('authenticated', 'drillrig.usage_signs(date)', 'execute') c, has_table_privilege('authenticated', 'drillrig.usage_day', 'select') d`);
        expect(can[0]).toEqual({ a: false, b: false, c: false, d: false });
    });
});

describe('counting on the phone', () => {
    it('keeps odd seconds, sends whole minutes', () => {
        let w = addUse({}, '2026-12-22', { opens: 1 });
        expect(toSend(w)).toEqual([{ day: '2026-12-22', minutes: 0, opens: 1 }]);
        w = addUse(w, '2026-12-22', { secs: 130 });
        w = afterSent(w, toSend(w)[0]);
        expect(w).toEqual({ '2026-12-22': { secs: 10, opens: 0 } });
        expect(toSend(w)).toEqual([]);
    });
    it('drops days older than a week', () => {
        expect(Object.keys(addUse({ '2026-12-10': { secs: 600, opens: 1 }, '2026-12-16': { secs: 60, opens: 0 } }, '2026-12-22', { secs: 15 }))).toEqual(['2026-12-16', '2026-12-22']);
    });
    it('India day', () => {
        expect(indiaDay(Date.parse('2026-12-21T18:29:00Z'))).toBe('2026-12-21');
        expect(indiaDay(Date.parse('2026-12-21T18:31:00Z'))).toBe('2026-12-22');
    });
});
