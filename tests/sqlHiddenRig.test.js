// A hidden rig: supabase/drillrig/0050_hidden_rig.sql on real Postgres (PGlite).
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const [OWN, MGR] = ['a1', 'a2'].map((n) => `00000000-0000-4000-8000-0000000000${n}`);
let db; let co; let ids;
const as = (u) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u]);
const rows = async (s, p) => (await db.query(s, p)).rows;
const rpc = async (n, a, p) => Object.values((await rows(`select public.${n}(${a}) r`, p))[0])[0];
const mine = async () => (await rows(`select * from public.drillrig_my_company('Co A','SM')`))[0];
const first = (list) => list.filter((r) => r.is_default).map((r) => r.name);

beforeAll(async () => {
    db = new PGlite();
    await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
      create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(), raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`);
    for (const u of [OWN, MGR]) await db.query('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)', [u, `${u.slice(-2)}@x.com`, { full_name: `Name ${u.slice(-2)}` }]);
    for (const f of readdirSync(dir).filter((x) => /^00\d\d_.*\.sql$/.test(x) && !/^(0002|0036)/.test(x)).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
    await as(OWN);
    co = (await mine()).company_id;
    for (let i = 2; i <= 12; i++) await rpc('drillrig_save_rig', '$1,null,$2,$3', [co, `Rig ${i}`, `R${i}`]);
    ids = Object.fromEntries((await mine()).rigs.map((r) => [r.name, r.id]));
    await db.query(`insert into drillrig.member(company_id,user_id,email,display_name,role,status) values($1,$2,'m@x.com','Manager','manager','active')`, [co, MGR]);
    await db.query('insert into drillrig.member_rig(company_id,user_id,rig_id) values($1,$2,$3)', [co, MGR, ids['Rig 2']]);
}, 120000);

describe('0050 a hidden rig', () => {
    it('hiding the first of 12 rigs: it stays the first; Rig 2 keeps its own letters, for the owner, the team page and a manager', async () => {
        await as(OWN);
        await rpc('drillrig_archive_rig', '$1,$2,true', [co, ids['Rig 1']]);
        const me = await mine();
        expect(me.rigs).toHaveLength(12);
        expect(first(me.rigs)).toEqual(['Rig 1']);
        expect(me.rigs[1]).toMatchObject({ name: 'Rig 2', bill_prefix: 'R2', is_default: false, archived: false });
        expect(first((await rpc('drillrig_team', '$1', [co])).rigs)).toEqual(['Rig 1']);
        await as(MGR);
        expect((await mine()).rigs.map((r) => [r.name, r.is_default])).toEqual([['Rig 2', false]]);
        // a record without a rig still goes to a rig that is in use
        expect((await rows('select drillrig.default_rig($1) id', [co]))[0].id).toBe(ids['Rig 2']);
    });
    it('the letters of a hidden rig are not given again, so it can be shown again', async () => {
        await as(OWN);
        await expect(rpc('drillrig_save_rig', '$1,null,$2,$3', [co, 'New', 'sm'])).rejects.toThrow(/already uses prefix SM/);
        await expect(rpc('drillrig_save_rig', '$1,$2,$3,$4', [co, ids['Rig 2'], 'Rig 2', 'SM'])).rejects.toThrow(/already uses prefix SM/);
        expect(await rpc('drillrig_save_rig', '$1,$2,$3,$4', [co, ids['Rig 2'], 'TN 45 AB 1234', 'R2'])).toMatchObject({ name: 'TN 45 AB 1234', bill_prefix: 'R2' });
        expect(await rpc('drillrig_archive_rig', '$1,$2,false', [co, ids['Rig 1']])).toMatchObject({ bill_prefix: 'SM', archived: false });
        expect(first((await mine()).rigs)).toEqual(['Rig 1']);
    });
    it('only the owner; running the file again changes nothing', async () => {
        await as(MGR);
        await expect(rpc('drillrig_save_rig', '$1,null,$2,$3', [co, 'X', 'XX'])).rejects.toThrow(/only the owner/i);
        await as(OWN);
        const before = (await mine()).rigs;
        await db.exec(readFileSync(new URL('0050_hidden_rig.sql', dir), 'utf8'));
        expect((await mine()).rigs).toEqual(before);
        await expect(db.query('set role authenticated').then(() => db.query('select drillrig.first_rig($1)', [co]))).rejects.toThrow(/permission denied/);
        await db.query('reset role');
    });
});
