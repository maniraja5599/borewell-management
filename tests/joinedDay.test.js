// The day a person joined: supabase/drillrig/0087_joined_day.sql on real Postgres (PGlite), and access.joinedDay.
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { setAccessFromServer, clearAccess, joinedDay } from '../src/cloud/access.js';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const [OWN, MGR] = ['b1', 'b2'].map((n) => `00000000-0000-4000-8000-0000000000${n}`);
let db; let co;
const as = (u) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u]);
const mine = async () => (await db.query(`select * from public.drillrig_my_company('Co A','SM')`)).rows[0];

beforeAll(async () => {
    db = new PGlite();
    await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
      create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(), raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`);
    for (const u of [OWN, MGR]) await db.query('insert into auth.users(id,email) values($1,$2)', [u, `${u.slice(-2)}@x.com`]);
    for (const f of readdirSync(dir).filter((x) => /^00\d\d_.*\.sql$/.test(x) && !/^(0002|0036)/.test(x)).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
    await db.exec(readFileSync(new URL('0087_joined_day.sql', dir), 'utf8')); // safe to run again
    await as(OWN);
    co = (await mine()).company_id;
    // 11:30 at night on 11 Dec in London = 12 Dec here
    await db.query(`update drillrig.member set created_at = '2026-12-11T23:30:00Z' where company_id = $1 and user_id = $2`, [co, OWN]);
    await db.query(`insert into drillrig.member(company_id,user_id,email,display_name,role,status,created_at) values($1,$2,'b2@x.com','Selvam','manager','active','2026-12-20T06:00:00Z')`, [co, MGR]);
}, 120000);

describe('0087 the day a person joined', () => {
    it('own business: the day in India time; the rest of the row is there as before', async () => {
        await as(OWN);
        const me = await mine();
        expect(me).toMatchObject({ company_id: co, company_name: 'Co A', role: 'owner', invites: [] });
        expect(me.rigs).toHaveLength(1);
        expect(me.companies).toEqual([{ company_id: co, name: 'Co A', role: 'owner', joined: '2026-12-12' }]);
    });
    it('Team: each person their own day', async () => {
        const team = (await db.query('select public.drillrig_team($1) r', [co])).rows[0].r;
        expect(team.members.map((m) => [m.name, m.role, m.joined])).toEqual([[null, 'owner', '2026-12-12'], ['Selvam', 'manager', '2026-12-20']]);
    });
});

describe('joinedDay on the phone', () => {
    beforeEach(() => { const d = new Map(); globalThis.window = { localStorage: { getItem: (k) => d.get(k) ?? null, setItem: (k, v) => d.set(k, v), removeItem: (k) => d.delete(k) } }; clearAccess(); });
    const row = (companies) => ({ company_id: 'co1', company_name: 'A', role: 'owner', access_rev: 1, rigs: [], companies, invites: [] });
    it('of the business that is open; empty when not signed in, on an old server, or when it is no day', () => {
        expect(joinedDay()).toBe('');
        setAccessFromServer(row([{ company_id: 'co9', joined: '2026-10-01' }, { company_id: 'co1', joined: '2026-12-12' }]));
        expect(joinedDay()).toBe('2026-12-12');
        setAccessFromServer(row([{ company_id: 'co1' }]));
        expect(joinedDay()).toBe('');
        setAccessFromServer(row([{ company_id: 'co1', joined: '<b>x</b>' }]));
        expect(joinedDay()).toBe('');
    });
});
