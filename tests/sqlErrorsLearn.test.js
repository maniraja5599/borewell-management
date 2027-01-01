// "App errors" that learns by itself (supabase/drillrig/0095) on real Postgres (PGlite).
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const [ADM, OWN, STAFF, QUIET] = Array.from({ length: 4 }, (_, i) => `00000000-0000-4000-8000-0000000000d${i}`);
let db; const co = {};
const rows = async (s, p) => (await db.query(s, p)).rows;
const as = (u) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u || '']);
const rpc = async (n, a = '', p = []) => Object.values((await rows(`select public.${n}(${a}) r`, p))[0])[0];
const file = (f) => db.exec(readFileSync(new URL(f, dir), 'utf8'));

beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
        create role anon; create role authenticated; create role service_role; create schema auth;
        create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(), raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
        create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid, created_at timestamptz default now(), updated_at timestamptz default now(), refreshed_at timestamp, user_agent text);
        create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
        create schema net; create table net.calls (id serial, body jsonb);
        create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns bigint language sql as $$ insert into net.calls (body) values (body) returning id $$;`);
    for (const [i, u] of [ADM, OWN, STAFF, QUIET].entries()) await db.query(`insert into auth.users (id, email) values ($1, $2)`, [u, `n${i}@gmail.com`]);
    const all = readdirSync(dir).filter((x) => /^00\d\d_.*\.sql$/.test(x) && !/^(0002|0036)/.test(x)).sort();
    for (const f of all.filter((x) => x < '0095')) await file(f);
    await db.query(`insert into drillrig.admin (user_id) values ($1)`, [ADM]);
    for (const u of [ADM, OWN, QUIET]) { await as(u); co[u] = (await rows(`select * from public.drillrig_my_company('Biz', 'RB')`))[0].company_id; }
    await db.query(`insert into drillrig.member (company_id, user_id, role) values ($1, $2, 'manager')`, [co[OWN], STAFF]);
    // An error from before 0095: it gets its bars from its first and its last day.
    await db.query(`insert into drillrig.app_error (sig, user_id, message, version, times, first_at, last_at) values (md5('old one|'), $1, 'old one', '2.150.0', 5, now() - interval '3 days', now() - interval '1 day')`, [OWN]);
    for (const f of all.filter((x) => x >= '0095')) await file(f);
    await file('0096_error_moments.sql'); // safe to run again
}, 120000);

const err = (message, x = {}) => ({ message, place: 'main-p9ux88Y2.js:1:5', page: 'home', version: '2.157.0', os: 'android', times: 1, ...x });
const log = async (u, list) => { await as(u); await rows('select public.drillrig_app_error($1::jsonb)', [JSON.stringify(list)]); };
const list = async () => { await as(ADM); return rpc('drillrig_admin_errors'); };
const one = async (m) => (await list()).find((x) => x.message === m);

describe('0095 errors that learn', () => {
    it('what was there before has bars on its first and last day', async () => {
        const x = await one('old one');
        expect(x.days).toHaveLength(14); expect(x.days.slice(-4)).toEqual([1, 0, 4, 0]);
        expect(x).toMatchObject({ before: 0, first_version: '2.150.0', closed: null });
    });
    it('steps and the phone come with the error; anything that is not a name of the app is dropped', async () => {
        await log(OWN, [err('boom', { times: 2, steps: [{ p: 'bill', b: 'saveBtn', s: 3, n: 2 }, { p: 'Raju Kumar', b: 'call 98427 00001', s: 'x' }, { p: 'home', b: 'pay9842700001' }, 5, 'x', { p: 'late' }],
            env: { mem: 4, free: 12, net: '4g', as: 'play', bills: 210, name: 'Raju', phone: '9842700001' } })]);
        const { who, days } = await one('boom');
        expect(who[0].steps).toEqual([{ p: 'bill', b: 'saveBtn', s: 3, n: 2 }, {}, { p: 'home' }]);
        expect(who[0].env).toEqual({ mem: 4, free: 12, net: '4g', as: 'play', bills: 210 });
        expect(days.at(-1)).toBe(2);
        await log(OWN, [err('boom')]); // an older version of the app sends no steps: the ones known stay
        const b = await one('boom');
        expect(b.who[0].steps).toHaveLength(3); expect(b.days.at(-1)).toBe(3); expect(b.times).toBe(3);
        for (const bad of [{ steps: 'x', env: [] }, { steps: {}, env: 'x' }, { steps: [[]], env: null }]) await log(STAFF, [err('odd', bad)]);
        expect((await one('odd')).times).toBe(3);
    });
    it('closed and back again: it says when and in which version, and the bars go on', async () => {
        const { sig } = await one('boom');
        expect(await rpc('drillrig_admin_fixed_in', '$1, $2', [sig, '2.158.0'])).toBe(1);
        expect(await one('boom')).toBeUndefined();
        await log(STAFF, [err('boom', { version: '2.158.0' })]);
        const x = await one('boom');
        expect(x.closed.in).toBe('2.158.0'); expect(Date.parse(x.closed.at)).toBeGreaterThan(0);
        expect(x.days.at(-1)).toBe(4);
        expect(await rpc('drillrig_admin_error_undo', '$1', [sig])).toBe(1);
        const y = await one('boom');
        expect(y.people).toBe(2); expect(y.who.find((w) => w.steps)).toBeTruthy(); expect(y.closed).toBe(null);
    });
    it('health: people with a problem of the people who used it; a hint and the super admin do not count', async () => {
        await log(QUIET, [err('Phone space is nearly full', { place: '' })]); await log(ADM, [err('mine')]);
        await db.query(`insert into drillrig.device (user_id, device_id, opened_as, os, app_version) values ($1, 'dev-00000001', 'play', 'android', '2.157.0'), ($2, 'dev-00000002', 'browser', 'ios', '2.150.0')`, [OWN, STAFF]);
        await as(ADM); const h = await rpc('drillrig_admin_error_health');
        expect(h.days).toHaveLength(14); expect(h.days.at(-1)).toMatchObject({ used: 3, bad: 2 });
        expect(h.days.at(-4)).toMatchObject({ bad: 1 });
        expect(h).toMatchObject({ phones: 2, os: { android: 1, ios: 1 }, versions: { '2.157.0': 1, '2.150.0': 1 }, as: { play: 1, browser: 1 } });
        expect(h.server).toEqual({ mails: 0, waiting: 0, push: 0, push_bad: 0, alerts: 0 });
    });
    it('0096: the time it happened, not the time it was told; page and button of each moment', async () => {
        await log(OWN, [err('late', { times: 2, seen: [{ ago: 172800, p: 'bill', b: 'saveBtn', s: 4 }, { ago: 90000, p: 'Raju Kumar', b: 'call 98427', s: 'x' }, { ago: 'x' }, { ago: -5 }, 7] })]);
        let x = await one('late'); const old = (s) => Math.round((Date.now() - Date.parse(s)) / 1000);
        expect(Math.abs(old(x.last_at) - 90000)).toBeLessThan(30); expect(Math.abs(old(x.first_at) - 172800)).toBeLessThan(30);
        expect(x.days.at(-1)).toBe(0); expect(x.days.reduce((a, b) => a + b, 0)).toBe(2);
        expect(x.who[0].seen).toHaveLength(2); expect(x.who[0].seen[1]).toMatchObject({ p: 'bill', b: 'saveBtn', s: 4, v: '2.157.0' }); expect(Object.keys(x.who[0].seen[0]).sort()).toEqual(['at', 'v']);
        expect(x.who[0].place).toBe('main-p9ux88Y2.js:1:5');
        for (let i = 0; i < 4; i += 1) await log(OWN, [err('late', { seen: [1, 2, 3].map((k) => ({ ago: 100 - i * 10 - k, p: 'home' })) })]);
        x = await one('late'); expect(x.who[0].seen).toHaveLength(10); expect(old(x.last_at)).toBeLessThan(120);
        await log(OWN, [err('late')]); expect(old((await one('late')).last_at)).toBeLessThan(30); // an older app: now, and the moments stay
        await rpc('drillrig_admin_fixed_in', '$1, $2', [x.sig, '2.158.0']); await rpc('drillrig_admin_error_undo', '$1', [x.sig]);
        expect((await one('late')).who[0].seen).toHaveLength(10);
        for (const bad of [{ seen: 'x' }, { seen: {} }, { seen: null }, { seen: [{ ago: 9999999 }] }]) await log(STAFF, [err('odd2', bad)]);
        expect((await one('odd2')).times).toBe(4); await rpc('drillrig_admin_fixed_in', '$1, $2', [(await one('odd2')).sig, null]); await rpc('drillrig_admin_fixed_in', '$1, $2', [x.sig, null]);
    });
    it('0096: small ones never ring the phone, slow internet is no phone with a problem; the room is told', async () => {
        for (const m of ['Opening took 5 to 10 seconds, slow internet', 'caught pnl: x', 'A tap was answered after 1 to 3 seconds: a', 'big one']) for (const u of [OWN, STAFF]) await log(u, [err(m, { place: '' })]);
        expect((await rows('select distinct message m from drillrig.app_error where told_at is not null')).map((q) => q.m)).toContain('big one');
        expect((await rows(`select 1 from drillrig.app_error where told_at is not null and message ~ '^(Opening|caught|A tap)'`))).toHaveLength(0);
        expect((await rows(`select bool_and(soft) s from drillrig.app_error_day where sig = md5('Opening took 5 to 10 seconds, slow internet|')`))[0].s).toBe(true);
        await as(ADM); const { room } = await rpc('drillrig_admin_error_health'); expect(room.errors).toBeGreaterThan(1000); expect(room.all).toBeGreaterThan(room.errors);
        for (const m of ['Opening took 5 to 10 seconds, slow internet', 'caught pnl: x', 'A tap was answered after 1 to 3 seconds: a', 'big one']) await rpc('drillrig_admin_fixed_in', '$1, $2', [(await one(m)).sig, null]);
    });
    it('the number of bills: only the owner of that business', async () => {
        await as(OWN); expect(await rpc('drillrig_my_bill_count', '$1', [co[OWN]])).toBe(0);
        for (const u of [STAFF, QUIET, null]) { await as(u); expect(await rpc('drillrig_my_bill_count', '$1', [co[OWN]])).toBe(null); }
    });
    it('users: the second page goes on where the first ends; the old call still works', async () => {
        await as(ADM);
        const all = (await rpc('drillrig_admin_users', 'null, 200')).map((u) => u.user_id);
        const p = async (o) => (await rpc('drillrig_admin_users', 'p_search => null, p_limit => 2, p_offset => $1', [o])).map((u) => u.user_id);
        expect(all).toHaveLength(4); expect([...await p(0), ...await p(2), ...await p(4)]).toEqual(all);
    });
    it('only the super admin; nobody reads the table; signed out cannot call', async () => {
        await as(OWN);
        for (const q of ['drillrig_admin_errors()', 'drillrig_admin_error_health()', `drillrig_admin_users()`]) await expect(rows(`select public.${q}`)).rejects.toThrow();
        await db.exec('set role authenticated'); await expect(rows('select * from drillrig.app_error_day')).rejects.toThrow(/permission/); await db.exec('reset role');
        await db.exec('set role anon'); for (const q of [`drillrig_app_error('[]')`, 'drillrig_admin_error_health()', 'drillrig_my_bill_count(null)']) await expect(rows(`select public.${q}`)).rejects.toThrow(/permission/); await db.exec('reset role');
    });
    it('days older than 60 go', async () => {
        await db.exec(`update drillrig.app_error_day set day = day - 61`); await log(OWN, [err('fresh')]);
        expect((await rows('select count(*)::int n from drillrig.app_error_day'))[0].n).toBe(1);
    });
    it('Services: the two voice services of Google are marked as not used, the rest stays', async () => {
        const r = await rows(`select id, what from drillrig.service where what like 'Not used%' order by id`); expect(r.map((x) => x.id)).toEqual(['google-ai-studio', 'google-cloud']);
    });
});
