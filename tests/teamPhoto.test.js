// Google picture of a team person on Home: supabase/drillrig/0079_team_photo.sql on real Postgres (PGlite), and teamList.facePhoto.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { facePhoto } from '../src/cloud/teamList.js';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const [OWN, MGR, BAD, OFF] = ['a1', 'a2', 'a3', 'a4'].map((n) => `00000000-0000-4000-8000-0000000000${n}`);
const PIC = 'https://lh3.googleusercontent.com/a/ACg8ocK_x-1=s96-c';
let db; let co;
const as = (u) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u]);
const team = async () => Object.fromEntries((await db.query('select public.drillrig_team($1) r', [co])).rows[0].r.members.map((m) => [m.user_id, m]));

beforeAll(async () => {
    db = new PGlite();
    await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
      create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(), raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`);
    for (const [u, meta] of [[OWN, {}], [MGR, { avatar_url: PIC }], [BAD, { avatar_url: 'https://evil.example/https://lh3.googleusercontent.com/a.png' }], [OFF, { picture: PIC }]]) await db.query('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)', [u, `${u.slice(-2)}@x.com`, { full_name: 'N', ...meta }]);
    for (const f of readdirSync(dir).filter((x) => /^00\d\d_.*\.sql$/.test(x) && !/^(0002|0036)/.test(x)).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
    await db.exec(readFileSync(new URL('0079_team_photo.sql', dir), 'utf8')); // safe to run again
    await as(OWN);
    co = (await db.query(`select * from public.drillrig_my_company('Co A','SM')`)).rows[0].company_id;
    for (const [u, role] of [[MGR, 'manager'], [BAD, 'manager'], [OFF, 'office']]) await db.query(`insert into drillrig.member(company_id,user_id,email,display_name,role,status,perms) values($1,$2,$3,'P',$4,'active','{"team":true}')`, [co, u, `${u.slice(-2)}@x.com`, role]);
}, 120000);

describe('0079 the picture of a team person', () => {
    it('the owner gets the Google picture; any other address and no picture are empty', async () => {
        await as(OWN);
        const t = await team();
        expect([OWN, MGR, BAD, OFF].map((u) => t[u].photo)).toEqual([null, PIC, null, PIC]);
        expect(t[MGR]).toMatchObject({ role: 'manager', email: 'a2@x.com', status: 'active', is_me: false }); // the rest as before
    });
    it('nobody else gets pictures', async () => {
        await as(OFF);
        const t = await team().catch(() => ({}));
        expect(Object.values(t).every((m) => !m.photo)).toBe(true);
    });
});

describe('facePhoto', () => {
    it('one small size, only from Google', () => {
        expect(facePhoto(PIC)).toBe(PIC);
        expect(facePhoto('https://lh3.googleusercontent.com/a/abc')).toBe('https://lh3.googleusercontent.com/a/abc=s96-c');
        for (const bad of ['', null, 'https://evil.example/a.png', 'http://lh3.googleusercontent.com/a', 'https://lh3.googleusercontent.com.evil.in/a', 'https://lh3.googleusercontent.com/a"onerror=1', 'javascript:alert(1)']) expect(facePhoto(bad)).toBe('');
    });
});
