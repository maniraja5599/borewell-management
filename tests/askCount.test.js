// How much Chittu is used: the counting on the phone (ask/askCount.js) and on the server (supabase/drillrig/0090, real Postgres: PGlite).
import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { addCount, afterSent, indiaDay, waiting } from '../src/features/ask/askCount.js';

const day = (back = 0) => indiaDay(Date.now() - back * 864e5);
const start = { user: 'u', days: {}, sent: {} };

describe('counting on the phone', () => {
    it('one line for a subject, a language, typed or spoken; what was not understood too', () => {
        let d = start;
        for (const x of [{ topic: 'due' }, { topic: 'due', voice: true }, { topic: 'due' }, { topic: '', miss: true, lang: 'ta' }, { topic: 'Ravi 98765', lang: 'other' }]) d = addCount(d, { day: '2026-12-30', ...x });
        expect(waiting(d)).toEqual([
            { day: '2026-12-30', topic: 'due', lang: 'en', voice: false, n: 2, miss: 0 }, { day: '2026-12-30', topic: 'due', lang: 'en', voice: true, n: 1, miss: 0 },
            { day: '2026-12-30', topic: 'none', lang: 'ta', voice: false, n: 1, miss: 1 }, { day: '2026-12-30', topic: 'none', lang: 'xx', voice: false, n: 1, miss: 0 }]);
        expect(JSON.stringify(d)).not.toMatch(/Ravi|987/);
    });
    it('sent once; a question asked meanwhile goes the next time; 7 days are kept', () => {
        let d = addCount(start, { day: '2026-12-30', topic: 'due' });
        const list = waiting(d);
        d = afterSent(addCount(d, { day: '2026-12-30', topic: 'due' }), list);
        expect(waiting(d)).toMatchObject([{ n: 2 }]);
        d = afterSent(d, waiting(d)); expect(waiting(d)).toEqual([]);
        for (let i = 1; i < 10; i++) d = addCount(d, { day: `2027-01-0${i}`, topic: 'due' });
        expect(Object.keys(d.days)).toHaveLength(7);
    });
});

const id = (i) => `00000000-0000-4000-8000-0000000f${String(i).padStart(4, '0')}`;
const [ADM, A, B, NOBODY] = [0, 1, 2, 3].map(id);
let db;
const as = (u) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u || '']);
const rpc = async (u, n, a = '', p = []) => { await as(u); return Object.values((await db.query(`select public.${n}(${a}) r`, p)).rows[0])[0]; };
const send = (u, list, dev = 'device-0001', os = 'android') => rpc(u, 'drillrig_ask_count', '$1,$2,$3::jsonb', [dev, os, JSON.stringify(list)]);
const line = (o) => ({ day: day(), topic: 'due', lang: 'en', voice: false, n: 1, miss: 0, ...o });
const page = (span = 'today', u = ADM) => rpc(u, 'drillrig_admin_chittu', '$1', [span]);

describe('0090 on the server', () => {
    beforeAll(async () => {
        db = new PGlite();
        await db.exec(`
            create role anon; create role authenticated; create role service_role; create schema auth;
            create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(), raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
            create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid, created_at timestamptz default now(), updated_at timestamptz default now(), refreshed_at timestamp, user_agent text);
            create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
            create schema net; create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns bigint language sql as $$ select 1::bigint $$;`);
        const dir = new URL('../supabase/drillrig/', import.meta.url);
        for (const f of readdirSync(dir).filter((x) => /^00\d\d_.*\.sql$/.test(x) && !/^(0002|0036)/.test(x)).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
        await db.exec(readFileSync(new URL('0090_ask_use.sql', dir), 'utf8')); // safe to run again
        for (const [u, back] of [[ADM, 90], [A, 0], [B, 3], [NOBODY, 0]]) await db.query('insert into auth.users (id, email, created_at) values ($1, $2, $3)', [u, `${u.slice(-4)}@gmail.com`, new Date(Date.now() - back * 864e5).toISOString()]);
        await db.query('insert into drillrig.admin (user_id) values ($1)', [ADM]);
        for (const [u, name] of [[ADM, 'My test'], [A, 'Vel'], [B, 'Raju']]) { await as(u); await db.query(`select * from public.drillrig_my_company($1, 'RB')`, [name]); }
    }, 120000);

    it('an empty page before anybody asked', async () => {
        const p = await page(); expect(p).toMatchObject({ people: 0, n: 0, voice: 0, miss: 0, fresh: 0, topics: [], missed: [], langs: [], phones: [] }); expect(p.days).toHaveLength(8);
    });
    it('the totals of a day: the same sent twice counts once, a bigger total takes its place, two phones are added', async () => {
        const list = [line({ n: 3 }), line({ voice: true, n: 2, miss: 1, lang: 'ta' }), line({ topic: 'novoice', voice: true, n: 2 })];
        await send(A, list); await send(A, list); await send(A, [line({ n: 5 })]); await send(A, [line({ n: 4 })], 'device-0002');
        await send(B, [line({ topic: 'none', lang: 'hi', n: 1, miss: 1 })], 'device-0003', 'ios');
        const p = await page();
        expect(p).toMatchObject({ people: 2, n: 12, voice: 2, miss: 2, novoice: 2, fresh: 2, came: 2 });
        expect(p.topics).toEqual([{ id: 'due', n: 11, people: 1 }, { id: 'none', n: 1, people: 1 }]);
        expect(p.missed).toEqual([{ id: 'due', n: 1, people: 1 }, { id: 'none', n: 1, people: 1 }]);
        expect(p.langs).toEqual([{ id: 'en', n: 9 }, { id: 'ta', n: 2 }, { id: 'hi', n: 1 }]);
        expect(p.phones).toEqual([{ id: 'android', people: 1 }, { id: 'ios', people: 1 }]);
        expect(p.days.at(-1)).toEqual({ day: day(), typed: 10, voice: 2 });
    });
    it('other days: 7 and 30; who asked before is not new', async () => {
        await send(B, [line({ day: day(2), n: 7 })]);
        expect(await page('week')).toMatchObject({ n: 19, people: 2, fresh: 2 }); expect((await page('week')).days).toHaveLength(8);
        expect((await page('month')).days).toHaveLength(30);
        expect(await page()).toMatchObject({ n: 12, fresh: 1 });
    });
    it('wrong lines, old days, somebody without a business and the super admin are left out', async () => {
        await send(A, [line({ topic: 'Ravi Kumar' }), line({ n: -1 }), line({ n: 1, miss: 9 }), line({ day: day(20) }), line({ day: day(-2) }), line({ lang: 'fr' }), line({ day: '2026-99-99' }), { junk: 1 }, 7, line({ topic: 'gst' })]);
        await send(NOBODY, [line({ n: 50 })]); await send(ADM, [line({ n: 50 })]); await send(null, [line({ n: 50 })]); await send(A, { a: 1 });
        expect(await page()).toMatchObject({ n: 13, people: 2 });
    });
    it('the Today page: 14 days of new users, Chittu in one line', async () => {
        const t = await rpc(ADM, 'drillrig_admin_today_more', '$1', ['today']);
        expect(t.chittu).toEqual({ people: 2, n: 13, voice: 2, miss: 2 });
        expect(t.days).toHaveLength(14); expect(t.days.at(-1)).toEqual({ day: day(), n: 2 }); expect(t.days.at(-4)).toEqual({ day: day(3), n: 1 });
        expect((await rpc(ADM, 'drillrig_admin_today_more', '$1', ['yesterday'])).chittu.n).toBe(0);
    });
    it('only the super admin reads; nobody touches the table', async () => {
        await expect(page('today', A)).rejects.toThrow(); await expect(rpc(A, 'drillrig_admin_today_more', '$1', ['today'])).rejects.toThrow(); await expect(page('year')).rejects.toThrow('Choose the days');
        const r = (await db.query(`select has_table_privilege('authenticated','drillrig.ask_use','select') a, has_table_privilege('anon','drillrig.ask_use','insert') b, has_function_privilege('authenticated','drillrig.ask_rows(date,date)','execute') c,
            has_function_privilege('anon','public.drillrig_ask_count(text,text,jsonb)','execute') d`)).rows[0];
        expect(Object.values(r)).toEqual([false, false, false, false]);
    });
    it('App errors: how many of the people who had it use the repaired version', async () => {
        for (const u of [A, B]) await rpc(u, 'drillrig_app_error', '$1::jsonb', [JSON.stringify([{ message: 'pdf broke', place: 'a.js:1', page: 'history', version: '2.128.0', times: 1 }])]);
        const sig = (await rpc(ADM, 'drillrig_admin_errors'))[0].sig; await rpc(ADM, 'drillrig_admin_fixed_in', '$1,$2', [sig, '2.150.0']);
        for (const [u, v] of [[A, '2.150.1'], [B, '2.149.0']]) await rpc(u, 'drillrig_seen', '$1,$2,$3,$4', ['device-0009', 'browser', 'android', v]);
        expect(await rpc(ADM, 'drillrig_admin_errors_updated')).toEqual([{ sig, people: 2, have: 1 }]);
        await expect(rpc(A, 'drillrig_admin_errors_updated')).rejects.toThrow();
    });
    it('old days go after 120 days', async () => {
        await db.query(`update drillrig.ask_use set day = day - 130 where user_id = $1`, [B]); await send(A, [line({ topic: 'emi' })]);
        expect((await db.query('select count(*)::int n from drillrig.ask_use where user_id = $1', [B])).rows[0].n).toBe(0);
    });
});
