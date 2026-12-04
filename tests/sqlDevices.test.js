// How users open the app + reach-out data (supabase/drillrig/0024_devices_seen.sql) on real Postgres (PGlite).
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const sql = (f) => readFileSync(new URL(f, dir), 'utf8');
const ADMIN = '00000000-0000-4000-8000-0000000000e1';
const OWNER = '00000000-0000-4000-8000-0000000000e2';
const IDLE = '00000000-0000-4000-8000-0000000000e3';

let db;
const as = (uid) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid]);
const one = async (q, p) => (await db.query(q, p)).rows[0];
const rpc = async (name, args = '', params = []) => Object.values(await one(`select public.${name}(${args}) as r`, params))[0];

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
        insert into auth.users (id, email, raw_user_meta_data) values ('${ADMIN}', 'dev@x.com', '{}'),
            ('${OWNER}', 'owner@x.com', '{"full_name":"Ravi Kumar"}'), ('${IDLE}', 'idle@x.com', '{}');
        insert into auth.sessions (user_id, user_agent, updated_at) values
            ('${IDLE}', 'Mozilla/5.0 (Windows NT 10.0)', now() - interval '20 days'),
            ('${IDLE}', 'Mozilla/5.0 (Linux; Android 14) Mobile', now() - interval '18 days');
    `);
    const files = readdirSync(dir).filter((f) => /^00\d\d_.*\.sql$/.test(f) && f !== '0002_soft_delete_and_size_limit.sql').sort();
    for (const f of files) await db.exec(sql(f));
    await db.exec(`insert into drillrig.admin (user_id) values ('${ADMIN}')`);
    await as(OWNER);
    const c = (await one(`select * from public.drillrig_my_company('Ravi Borewells', 'RB')`)).company_id;
    await rpc('drillrig_push', '$1, $2::jsonb', [c, JSON.stringify([{ kind: 'bill', id: 'B1', data: { id: 'B1', billNo: 'RB-1', snapshot: { grandTotal: 100 } } }])]);
    await as(IDLE);
    await one(`select * from public.drillrig_my_company('Your Borewell Company', 'AB')`);
}, 120000);

describe('0024 drillrig_seen', () => {
    it('keeps one row per phone and way of opening; a repeat only moves last_seen', async () => {
        await as(OWNER);
        await rpc('drillrig_seen', '$1, $2, $3, $4', ['dev-aaaa-1111', 'browser', 'android', '2.35.0']);
        await rpc('drillrig_seen', '$1, $2, $3, $4', ['dev-aaaa-1111', 'play', 'android', '2.35.0']);
        await rpc('drillrig_seen', '$1, $2, $3, $4', ['dev-aaaa-1111', 'play', 'android', '2.35.1']);
        const rows = (await db.query(`select opened_as, app_version from drillrig.device where user_id = $1 order by opened_as`, [OWNER])).rows;
        expect(rows).toEqual([{ opened_as: 'browser', app_version: '2.35.0' }, { opened_as: 'play', app_version: '2.35.1' }]);
    });

    it('cleans odd values and ignores signed-out or short ids', async () => {
        await as(OWNER);
        await rpc('drillrig_seen', '$1, $2, $3, null', ['dev-bbbb-2222', 'hacked', 'beos']);
        expect(await one(`select opened_as, os from drillrig.device where device_id = 'dev-bbbb-2222'`)).toEqual({ opened_as: 'browser', os: 'other' });
        await rpc('drillrig_seen', '$1, $2, $3, null', ['short', 'play', 'android']);
        await as('');
        await rpc('drillrig_seen', '$1, $2, $3, null', ['dev-cccc-3333', 'play', 'android']);
        expect((await one(`select count(*)::int as n from drillrig.device where device_id in ('short', 'dev-cccc-3333')`)).n).toBe(0);
    });

    it('stops at 20 rows per user', async () => {
        await as(OWNER);
        for (let i = 0; i < 25; i++) await rpc('drillrig_seen', '$1, $2, $3, null', [`dev-many-${String(i).padStart(4, '0')}`, 'browser', 'windows']);
        expect((await one(`select count(*)::int as n from drillrig.device where user_id = $1`, [OWNER])).n).toBe(20);
        await db.exec(`delete from drillrig.device where device_id like 'dev-many-%'`);
    });

    it('nobody reads the table directly', async () => {
        const g = await one(`select has_table_privilege('authenticated', 'drillrig.device', 'select') as s`);
        expect(g.s).toBe(false);
    });
});

describe('0024 admin users list', () => {
    it('only admins', async () => {
        await as(OWNER);
        await expect(rpc('drillrig_admin_users', 'null, 50')).rejects.toThrow(/not an admin/);
    });

    it('returns devices, the latest sign-in browser line and bills per business', async () => {
        await as(ADMIN);
        const list = await rpc('drillrig_admin_users', 'null, 50');
        const owner = list.find((u) => u.user_id === OWNER);
        const idle = list.find((u) => u.user_id === IDLE);
        expect(owner.devices.map((d) => d.opened_as).sort()).toEqual(['browser', 'browser', 'play']);
        expect(owner.businesses[0]).toMatchObject({ name: 'Ravi Borewells', role: 'owner', bills: 1, customers: 0 });
        expect(idle.devices).toBeNull();
        expect(idle.signin_agent).toMatch(/Android/);
        expect(idle.businesses[0]).toMatchObject({ bills: 0 });
    });
});
