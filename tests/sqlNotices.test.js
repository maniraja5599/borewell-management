// A wish or message from the super admin (supabase/drillrig/0046) on real Postgres (PGlite).
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { alertMessage, joinAlerts } from '../supabase/functions/drillrig-push/messages.js';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const [ADM, OWN, STAFF, QUIET, ALONE] = Array.from({ length: 5 }, (_, i) => `00000000-0000-4000-8000-0000000000c${i}`);
let db; const co = {};
const rows = async (s, p) => (await db.query(s, p)).rows;
const as = (u) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u || '']);
const rpc = async (n, a = '', p = []) => Object.values((await rows(`select public.${n}(${a}) r`, p))[0])[0];
const send = async (p) => { await as(ADM); return rpc('drillrig_admin_notice_send', '$1::jsonb', [JSON.stringify({ pic: 'gift', body: 'Good bores', from: day(0), till: day(2), who: 'all', phone: false, ...p })]); };
const seen = async (u) => { await as(u); return (await rpc('drillrig_notice'))?.title ?? null; };
const day = (n) => new Date(Date.now() + 330 * 60000 + n * 864e5).toISOString().slice(0, 10);
const queue = () => rows(`select only_to, data from drillrig.alert_queue where kind = 'notice' order by id`);
const clear = () => db.exec(`update drillrig.notice set stopped_at = now(); delete from drillrig.alert_queue;`);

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
    await db.exec(readFileSync(new URL('0047_notice_only_me.sql', dir), 'utf8')); // safe to run again
    await db.exec('update drillrig.festival set is_on = false'); // on a festival its own wish goes out too: tests/sqlFestivals.test.js
    await db.query(`insert into drillrig.admin (user_id) values ($1)`, [ADM]);
    for (const u of [ADM, OWN, QUIET]) { await as(u); co[u] = (await rows(`select * from public.drillrig_my_company('Biz', 'RB')`))[0].company_id; }
    await db.query(`insert into drillrig.member (company_id, user_id, role) values ($1, $2, 'manager')`, [co[OWN], STAFF]);
    for (const u of [ADM, OWN, STAFF]) await db.query(`insert into drillrig.usage_day (user_id, day) values ($1, $2)`, [u, day(0)]);
    for (const [n, u, c] of [[1, OWN, co[OWN]], [2, OWN, co[OWN]], [3, STAFF, co[OWN]], [4, QUIET, co[QUIET]], [5, ADM, co[ADM]]]) {
        await db.query(`insert into drillrig.push_sub (company_id, user_id, endpoint, p256dh, auth) values ($1, $2, $3, 'pppppppppppppppppppppppp', 'aaaaaaaaaaaa')`, [c, u, `https://push.example.com/p-${n}`]);
    }
}, 120000);

describe('0046 message to users', () => {
    it('nothing sent: nobody sees anything', async () => { expect(await seen(OWN)).toBe(null); });
    it('only the super admin can send, list or stop; nobody reads the table', async () => {
        await as(OWN);
        for (const q of [`drillrig_admin_notices()`, `drillrig_admin_notice_send('{}'::jsonb)`, `drillrig_admin_notice_stop(1)`]) await expect(rows(`select public.${q}`)).rejects.toThrow();
        await db.exec('set role authenticated');
        await expect(rows('select * from drillrig.notice')).rejects.toThrow(/permission/);
        await expect(rows('select drillrig.notice_tick()')).rejects.toThrow(/permission/);
        await db.exec('reset role');
        await db.exec('set role anon'); await expect(rows('select public.drillrig_notice()')).rejects.toThrow(/permission/); await db.exec('reset role');
    });
    it('everyone, only owners, only people not using it', async () => {
        await send({ title: 'All' });
        expect([await seen(OWN), await seen(STAFF), await seen(QUIET), await seen(null)]).toEqual(['All', 'All', 'All', null]);
        await clear(); await send({ title: 'Owners', who: 'owners' });
        expect([await seen(OWN), await seen(STAFF)]).toEqual(['Owners', null]);
        await clear(); await send({ title: 'Mine', who: 'me', phone: true });
        expect([await seen(ADM), await seen(OWN), await seen(STAFF), await seen(QUIET)]).toEqual(['Mine', null, null, null]);
        expect((await queue()).map((q) => q.only_to)).toEqual([ADM]); // only their own phone
        await clear(); await send({ title: 'Quiet', who: 'quiet' });
        await db.query(`insert into drillrig.usage_day (user_id, day) values ($1, $2)`, [QUIET, day(0)]); // they came back: still theirs to see
        expect([await seen(OWN), await seen(QUIET)]).toEqual([null, 'Quiet']);
        await db.query(`delete from drillrig.usage_day where user_id = $1`, [QUIET]);
        await clear();
    });
    it('the newest one shows; a stopped one, one not started and an old one do not', async () => {
        await send({ title: 'Later', from: day(3), till: day(4) }); expect(await seen(OWN)).toBe(null);
        await send({ title: 'First' }); const b = await send({ title: 'Second' }); expect(await seen(OWN)).toBe('Second');
        await as(ADM); await rpc('drillrig_admin_notice_stop', '$1', [b.id]); expect(await seen(OWN)).toBe('First');
        await db.exec(`update drillrig.notice set from_day = from_day - 9, till_day = till_day - 9 where title = 'First'`); expect(await seen(OWN)).toBe(null);
        await clear();
    });
    it('phone message: one for each person, once, at 9 AM of the first day when it starts later', async () => {
        expect((await send({ title: 'Now', phone: true, who: 'all' })).told).toBe(4);
        expect((await queue()).map((q) => q.only_to).sort()).toEqual([ADM, OWN, STAFF, QUIET].sort());
        await rows('select drillrig.notice_tick()'); expect(await queue()).toHaveLength(4);
        await clear(); const r = await send({ title: 'Tomorrow', phone: true, from: day(1), till: day(2) });
        expect(r.told).toBe(0); await rows('select drillrig.notice_tick()'); expect(await queue()).toHaveLength(0);
        await db.query(`update drillrig.notice set from_day = $1 where id = $2`, [day(0), r.id]);
        expect((await rows('select drillrig.notice_tick() n'))[0].n).toBe(4);
        expect((await rows('select drillrig.notice_tick() n'))[0].n).toBe(0);
        await clear();
    });
    it('wrong input says what to do; two quick taps send one', async () => {
        await expect(send({ title: '' })).rejects.toThrow(/title/);
        await expect(send({ title: 'x'.repeat(51) })).rejects.toThrow(/title/);
        await expect(send({ title: 'Hello', body: 'y'.repeat(141) })).rejects.toThrow(/140/);
        await expect(send({ title: 'Hello', till: day(-3) })).rejects.toThrow(/before/);
        await expect(send({ title: 'Hello', till: day(90) })).rejects.toThrow(/60 days/);
        await expect(send({ title: 'Hello', from: 'soon' })).rejects.toThrow(/dates/);
        await expect(send({ title: 'Hello', who: 'you' })).rejects.toThrow(/who/);
        await send({ title: 'Twice' }); await expect(send({ title: 'Twice' })).rejects.toThrow(/already/);
        await as(ADM); const l = await rpc('drillrig_admin_notices');
        expect(l.rows[0]).toMatchObject({ title: 'Twice', stopped: false }); expect(l.people.all).toEqual({ all: 4, phones: 4 }); expect(l.people.me).toEqual({ all: 1, phones: 1 }); expect(l.people.quiet).toEqual({ all: 1, phones: 1 });
    });
    it('the words on the phone', () => {
        expect(alertMessage('notice', { id: 7, title: 'Happy Pongal!', body: 'Good bores' })).toMatchObject({ title: 'Happy Pongal!', body: 'Good bores', tag: 'notice-7' });
        expect(alertMessage('notice', {})).toBe(null);
        expect(joinAlerts([{ kind: 'notice', data: { id: 1 } }])).toHaveLength(1);
    });
    it('0085: all messages of today, the festival wish first, five at most; an older app still gets one', async () => {
        await clear(); await db.exec(readFileSync(new URL('0085_many_notices.sql', dir), 'utf8')); // safe to run again
        const all = async (u) => { await as(u); return (await rpc('drillrig_notices')).map((n) => n.title); };
        expect(await all(OWN)).toEqual([]);
        await db.query(`insert into drillrig.notice (pic, title, body, from_day, till_day, who, fest, link) values ('f-newyear', 'Happy New Year', 'x', $1, $1, 'all', 'newyear', 'refer')`, [day(0)]);
        await send({ title: 'First' }); await send({ title: 'Owners only', who: 'owners' }); await send({ title: 'Tomorrow', from: day(1) });
        expect(await all(OWN)).toEqual(['Happy New Year', 'Owners only', 'First']); expect(await all(STAFF)).toEqual(['Happy New Year', 'First']);
        expect((await rpc('drillrig_notices'))[0]).toMatchObject({ pic: 'f-newyear', link: 'refer', from: day(0) });
        expect(await seen(OWN)).toBe('Owners only');
        for (const t of ['A1', 'B1', 'C1', 'D1']) await send({ title: t });
        expect(await all(OWN)).toEqual(['Happy New Year', 'D1', 'C1', 'B1', 'A1']);
        expect(await all(null)).toEqual([]);
        expect((await rows(`select has_function_privilege('anon', 'public.drillrig_notices()', 'execute') a, has_function_privilege('authenticated', 'public.drillrig_notices()', 'execute') b`))[0]).toEqual({ a: false, b: true });
        await clear();
    });
});
