// "Help us launch on Play Store" (supabase/drillrig/0039) on real Postgres (PGlite) with a stand-in for pg_net.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const [ADM, OWN, IOS, NEW, PLAY, NO] = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6'].map((n) => `00000000-0000-4000-8000-0000000000${n}`);
let db; const co = {};
const as = (u) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u]);
const rows = async (s, p) => (await db.query(s, p)).rows;
const rpc = async (n, a = '', p = []) => Object.values((await rows(`select public.${n}(${a}) r`, p))[0])[0];
const me = async (u) => { await as(u); return rpc('drillrig_tester_me'); };
const answer = async (u, yes, mail) => { await as(u); return rpc('drillrig_tester_answer', '$1,$2', [yes, mail]); };
const seen = async (u, how, os) => { await as(u); await rpc('drillrig_seen', '$1,$2,$3,$4', [`dev-${how}-${u.slice(-4)}`, how, os, '2.109.0']); };
const adminRows = async () => { await as(ADM); return (await rpc('drillrig_admin_testers')).rows; };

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
    for (const [i, u] of [ADM, OWN, IOS, NEW, PLAY, NO].entries()) await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, '{"full_name":"Raju Kumar"}')`, [u, `u${i}@gmail.com`]);
    for (const f of readdirSync(dir).filter((x) => /^00\d\d_.*\.sql$/.test(x) && !/^(0002|0036)/.test(x)).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
    await db.exec(readFileSync(new URL('0041_play_testers_wider.sql', dir), 'utf8')); // safe to run again
    await db.exec(`insert into drillrig.admin (user_id) values ('${ADM}')`);
    for (const u of [OWN, IOS, NEW, PLAY, NO]) {
        await as(u);
        co[u] = (await rows(`select * from public.drillrig_my_company('Raju Borewells', 'RB')`))[0].company_id;
        if (u !== NEW) await rpc('drillrig_push', '$1,$2::jsonb', [co[u], JSON.stringify([{ kind: 'bill', id: 'B1', data: { id: 'B1', billNo: 'RB-1', snapshot: { grandTotal: 100 } } }])]);
        await seen(u, 'browser', u === IOS ? 'ios' : 'android');
    }
    await seen(PLAY, 'play', 'android');
}, 120000);

describe('0039 play testers', () => {
    it('asks an Android user with a bill who is not on the Play app; without a bill only from the next day', async () => {
        const st = {}; for (const [k, u] of Object.entries({ OWN, IOS, NEW, PLAY, NO })) st[k] = (await me(u)).state;
        expect(st).toEqual({ OWN: 'ask', IOS: 'none', NEW: 'none', PLAY: 'none', NO: 'ask' });
        expect(await me(OWN)).toMatchObject({ login: 'u1@gmail.com', name: 'Raju', mail: null });
        await as(ADM); expect((await rpc('drillrig_admin_testers')).waiting_to_see).toBe(2);
        await as(''); expect(await rpc('drillrig_tester_me')).toEqual({ state: 'none' });
    });
    it('came back on a later day without a bill: asked, with other words (0041)', async () => {
        await db.query(`update auth.users set created_at = now() - interval '2 days' where id = $1`, [NEW]);
        expect(await me(NEW)).toMatchObject({ state: 'ask', bills: false, partner: false });
        expect((await me(OWN)).bills).toBe(true);
    });
    it('shown once: afterwards "later", never "ask" again', async () => {
        await as(OWN); await rpc('drillrig_tester_shown'); await rpc('drillrig_tester_shown');
        expect((await me(OWN)).state).toBe('later');
        await as(IOS); await rpc('drillrig_tester_shown');
        expect(await rows('select user_id from drillrig.tester')).toEqual([{ user_id: OWN }]);
    });
    it('keeps the mail; a wrong one is refused; it can be corrected before it is added', async () => {
        for (const bad of ['raju', 'raju@gmail', 'a b@gmail.com', "x'@gmail.com", 'a@b.com,c@d.com', '']) expect((await answer(OWN, true, bad)).ok, bad).toBe(false);
        expect(await answer(OWN, true, ' Raju.Play@Gmail.com ')).toMatchObject({ ok: true, state: 'yes', mail: 'raju.play@gmail.com' });
        expect(await answer(OWN, true, 'raju2@gmail.com')).toMatchObject({ mail: 'raju2@gmail.com' });
    });
    it('not interested: remembered, no mail kept; people never asked cannot get in', async () => {
        expect(await answer(NO, false, 'x@gmail.com')).toMatchObject({ ok: true, state: 'no', mail: null });
        await expect(answer(IOS, true, 'i@gmail.com')).rejects.toThrow(/not allowed/);
        await expect(answer('', true, 'i@gmail.com')).rejects.toThrow(/Sign in/);
    });
    it('admin only; "added" tells the phone once and opens the install page', async () => {
        await as(OWN);
        await expect(rpc('drillrig_admin_testers')).rejects.toThrow();
        await expect(rpc('drillrig_admin_testers_added', '$1::uuid[]', [[OWN]])).rejects.toThrow();
        await rpc('drillrig_push_save', '$1,$2,$3,$4,8,$5::text[]', [co[OWN], 'https://fcm.googleapis.com/fcm/send/own', 'B'.repeat(80), 'C'.repeat(22), ['papers']]);
        expect((await adminRows()).find((r) => r.user_id === OWN)).toMatchObject({ mail: 'raju2@gmail.com', login: 'u1@gmail.com', state: 'yes', business: 'Raju Borewells' });
        await db.exec('delete from drillrig.alert_queue; delete from net.calls');
        expect(await rpc('drillrig_admin_testers_added', '$1::uuid[]', [[OWN, NO, IOS]])).toEqual({ ok: true, added: 1, told: 1 });
        expect(await rpc('drillrig_admin_testers_added', '$1::uuid[]', [[OWN]])).toEqual({ ok: true, added: 0, told: 0 });
        expect(await rows('select kind, only_to from drillrig.alert_queue')).toEqual([{ kind: 'tester', only_to: OWN }]);
        expect((await rows('select count(*)::int n from net.calls'))[0].n).toBe(1);
        expect((await me(OWN)).state).toBe('added');
        expect(await answer(OWN, false, null)).toMatchObject({ state: 'added', mail: 'raju2@gmail.com' });
    });
    it('opened in the Play app: installed', async () => {
        await seen(OWN, 'play', 'android');
        expect((await me(OWN)).state).toBe('installed');
        expect((await adminRows()).find((r) => r.user_id === OWN).play_first).toBeTruthy();
    });
    it('it is on Play Store (0041): everyone on Android not on the Play app, one phone message ever, "no" stays no', async () => {
        await as(OWN);
        await expect(rpc('drillrig_admin_play_live', 'true')).rejects.toThrow(/not an admin/);
        await as(NEW);
        await rpc('drillrig_push_save', '$1,$2,$3,$4,8,$5::text[]', [co[NEW], 'https://fcm.googleapis.com/fcm/send/new', 'B'.repeat(80), 'C'.repeat(22), ['papers']]);
        await db.exec('delete from drillrig.alert_queue');
        await as(ADM);
        expect(await rpc('drillrig_admin_testers')).toMatchObject({ live_at: null, store_people: 1, store_phones: 1 });
        expect(await rpc('drillrig_admin_play_live', 'true')).toEqual({ ok: true, told: 1 });
        expect(await rows('select kind, only_to from drillrig.alert_queue')).toEqual([{ kind: 'store', only_to: NEW }]);
        const st = {}; for (const [k, u] of Object.entries({ OWN, IOS, NEW, PLAY, NO })) st[k] = (await me(u)).state;
        expect(st).toEqual({ OWN: 'installed', IOS: 'none', NEW: 'store', PLAY: 'none', NO: 'no' });
        await as(ADM);
        await rpc('drillrig_admin_play_live', 'false');
        expect((await me(NEW)).state).toBe('ask');
        await as(ADM);
        expect(await rpc('drillrig_admin_play_live', 'true')).toEqual({ ok: true, told: 0 });
        await rpc('drillrig_admin_play_live', 'false');
    });
    it('tables and inner functions are closed', async () => {
        const r = await rows(`select has_table_privilege('authenticated', 'drillrig.tester', 'select') t, has_function_privilege('authenticated', 'drillrig.tester_state(uuid)', 'execute') f,
            has_function_privilege('anon', 'public.drillrig_tester_me()', 'execute') a, has_function_privilege('anon', 'public.drillrig_admin_testers()', 'execute') b, has_table_privilege('authenticated', 'drillrig.play_launch', 'select') p, has_function_privilege('anon', 'public.drillrig_admin_play_live(boolean)', 'execute') l`);
        expect(r[0]).toEqual({ t: false, f: false, a: false, b: false, p: false, l: false });
    });
});
