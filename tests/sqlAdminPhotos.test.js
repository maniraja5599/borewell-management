// Google photos for the super admin lists (supabase/drillrig/0094) on real Postgres (PGlite), and what the page makes of them.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { photoUrl } from '../src/admin/photos.js';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const [ADM, A, B, C, D] = ['a1', 'a2', 'a3', 'a4', 'a5'].map((n) => `00000000-0000-4000-8000-0000000000${n}`);
const G = 'https://lh3.googleusercontent.com/';
let db; const co = {};
const as = (u) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u]);
const photos = async () => (await db.query('select public.drillrig_admin_photos() r')).rows[0].r;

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
    const meta = { [ADM]: { avatar_url: `${G}a/ADM=s96-c` }, [A]: { avatar_url: `${G}a/ACg8oc-x_1=s96-c` }, [B]: { picture: 'https://evil.example.com/a/x=s96-c' }, [C]: {}, [D]: { picture: `${G}a-/D9=s96-c` } };
    let i = 0; for (const u of [ADM, A, B, C, D]) await db.query('insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)', [u, `u${i++}@gmail.com`, meta[u]]);
    for (const f of readdirSync(dir).filter((x) => /^00\d\d_.*\.sql$/.test(x) && !/^(0002|0036)/.test(x)).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
    await db.exec(readFileSync(new URL('0094_admin_photos.sql', dir), 'utf8')); // safe to run again
    await db.exec(`insert into drillrig.admin (user_id) values ('${ADM}')`);
    for (const u of [ADM, A, B, C]) { await as(u); co[u] = (await db.query(`select * from public.drillrig_my_company('Biz', 'RB')`)).rows[0].company_id; }
    await db.query(`insert into drillrig.member (company_id, user_id, role) values ($1, $2, 'manager')`, [co[C], D]);
}, 120000);

describe('0094 Google photos', () => {
    it('each person, and each business with its owner’s; only addresses of Google', async () => {
        await as(ADM);
        expect(await photos()).toEqual({ [ADM]: 'a/ADM=s96-c', [co[ADM]]: 'a/ADM=s96-c', [A]: 'a/ACg8oc-x_1=s96-c', [co[A]]: 'a/ACg8oc-x_1=s96-c', [D]: 'a-/D9=s96-c' });
    });
    it('nobody but a super admin gets them', async () => {
        await as(A); await expect(photos()).rejects.toThrow(/not an admin/);
        await as(''); await expect(photos()).rejects.toThrow(/not an admin/);
        expect((await db.query(`select has_function_privilege('anon', 'public.drillrig_admin_photos()', 'execute') a, has_function_privilege('authenticated', 'public.drillrig_admin_photos()', 'execute') b`)).rows[0]).toEqual({ a: false, b: true });
    });
    it('the page makes the whole address, and nothing out of a strange text', () => {
        expect(photoUrl('a/ACg8oc-x_1=s96-c')).toBe(`${G}a/ACg8oc-x_1=s96-c`);
        for (const x of ['', null, undefined, 'a b', '"><img', 'x?y=1', 'javascript:1', 'a'.repeat(301)]) expect(photoUrl(x)).toBe('');
    });
});
