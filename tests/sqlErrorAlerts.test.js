// The super admin hears about app errors at once (supabase/drillrig/0069) on real Postgres (PGlite).
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { alertMessage } from '../supabase/functions/drillrig-push/messages.js';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const id = (i) => `00000000-0000-4000-8000-0000000f${String(i).padStart(4, '0')}`;
const [ADM, A, B, C, D, E, F] = [0, 1, 2, 3, 4, 5, 6].map(id);
let db;
const rows = async (s, p) => (await db.query(s, p)).rows;
const as = (u) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u || '']);
const rpc = async (u, n, a = '', p = []) => { await as(u); return Object.values((await rows(`select public.${n}(${a}) r`, p))[0])[0]; };
const err = (u, message, o = {}) => rpc(u, 'drillrig_app_error', '$1::jsonb', [JSON.stringify([{ message, place: 'a.js:1', page: 'history', version: '2.132.0', os: 'ios', times: 1, ...o }])]);
const told = async () => (await rows(`select data, not_before from drillrig.alert_queue where kind = 'adm_error' order by id`));
const why = async () => (await told()).map((r) => `${r.data.why}${r.data.back ? ' back' : ''}`);
const fixed = async (message, version = '2.133.0') => { const l = await rpc(ADM, 'drillrig_admin_errors'); return rpc(ADM, 'drillrig_admin_fixed_in', '$1,$2', [message ? l.find((x) => x.message === message).sig : '', version]); };
const SAVE = 'save InvalidStateError: closing';

beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
        create role anon; create role authenticated; create role service_role; create schema auth;
        create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(), raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
        create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid, created_at timestamptz default now(), updated_at timestamptz default now(), refreshed_at timestamp, user_agent text);
        create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
        create schema net; create table net.calls (id serial, body jsonb);
        create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns bigint language sql as $$ insert into net.calls (body) values (body) returning id $$;`);
    for (const f of readdirSync(dir).filter((x) => /^00\d\d_.*\.sql$/.test(x) && !/^(0002|0036)/.test(x)).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
    await db.exec(readFileSync(new URL('0069_error_alerts.sql', dir), 'utf8')); // safe to run again
    for (const [i, u] of [ADM, A, B, C, D, E, F].entries()) await db.query(`insert into auth.users (id, email) values ($1, $2)`, [u, `n${i}@gmail.com`]);
    await db.query(`insert into drillrig.admin (user_id) values ($1)`, [ADM]);
    const co = {};
    for (const u of [ADM, A]) { await as(u); co[u] = (await rows(`select * from public.drillrig_my_company($1, 'RB')`, [u === A ? 'Murugan Borewells' : 'My test']))[0].company_id; }
    await db.query(`insert into drillrig.push_sub (company_id, user_id, endpoint, p256dh, auth) values ($1, $2, 'https://push.example.com/adm', 'pppppppppppppppppppppppp', 'aaaaaaaaaaaa')`, [co[ADM], ADM]);
}, 120000);
beforeEach(async () => { await db.exec(`delete from drillrig.app_error; delete from drillrig.app_error_told; delete from drillrig.app_error_fixed; delete from drillrig.app_error_had; delete from drillrig.app_error_closed; delete from drillrig.alert_queue; delete from drillrig.admin_news`); });

describe('0069 error alerts', () => {
    it('a save that failed: at once, for one person, once, also at night', async () => {
        await err(A, SAVE); await err(A, SAVE); await err(A, SAVE, { times: 30 });
        const q = await told();
        expect(q).toHaveLength(1);
        expect(q[0].not_before).toBeNull();
        expect(alertMessage('adm_error', q[0].data)).toMatchObject({ title: 'Could not save: Murugan Borewells', body: 'Bills page, iPhone, version 2.132.0', url: './admin.html#tab=errors' });
        // the quiet hours: only the save goes through
        const at = (w) => rows(`select (drillrig.admin_when('2026-12-26 20:00+00', false, not ($1 = 'save'))) = '2026-12-26 20:00+00' as now`, [w]);
        expect([(await at('save'))[0].now, (await at('often'))[0].now]).toEqual([true, false]);
    });
    it('one small error is quiet; the fifth time of the same person is told once', async () => {
        await err(A, 'pdf broke'); await err(A, 'pdf broke', { times: 3 }); expect(await why()).toEqual([]);
        await err(A, 'pdf broke'); await err(A, 'pdf broke', { times: 9 });
        expect(await why()).toEqual(['often']);
        expect(alertMessage('adm_error', (await told())[0].data)).toMatchObject({ title: 'App error: Murugan Borewells', body: 'Bills page, 5 times, iPhone, version 2.132.0' });
    });
    it('a bad version on many phones: 1, 2, then doubling, not one message each', async () => {
        for (const u of [A, B, C, D, E, F]) await err(u, SAVE);
        const q = await told();
        expect(q.map((r) => r.data.people)).toEqual([1, 2, 3, 6]);
        expect(alertMessage('adm_error', q[1].data).title).toBe('Could not save: 2 phones');
    });
    it('one phone with many errors gives 3 messages a day, all phones 10 an hour', async () => {
        for (let i = 0; i < 6; i++) await err(A, `save x${'abcdef'[i]}`);
        expect(await told()).toHaveLength(3);
        for (const u of [B, C, D, E]) for (let i = 0; i < 3; i++) await err(u, `save ${u === B ? 'p' : u === C ? 'q' : u === D ? 'r' : 's'}${'abc'[i]}`);
        expect(await told()).toHaveLength(10);
    });
    it('Fixed: an old version stays quiet and is marked, the new version = it came back', async () => {
        await err(A, SAVE); expect(await fixed(SAVE)).toBe(1);
        await db.exec('delete from drillrig.alert_queue');
        await err(B, SAVE); await err(C, SAVE); expect(await why()).toEqual([]);
        expect((await rpc(ADM, 'drillrig_admin_errors'))[0]).toMatchObject({ old: true, fixed_in: '2.133.0', people: 2 });
        expect((await rows('select drillrig.day_numbers() d'))[0].d.errors).toBe(0);
        await err(D, SAVE, { version: '2.140.0' });
        expect(await why()).toEqual(['save back']);
        expect(alertMessage('adm_error', (await told())[0].data).title).toBe('It came back: 3 phones');
        expect((await rpc(ADM, 'drillrig_admin_errors'))[0].old).toBe(false);
        expect(await rpc(A, 'drillrig_my_fixed', '$1', ['2.140.0'])).toBe(false); // it is not fixed after all
    });
    it('"The problem you had is fixed": once, only on the new version, only who had it badly', async () => {
        await err(A, SAVE); await err(B, 'pdf broke', { times: 5 }); await err(C, 'pdf broke');
        await fixed(SAVE); await fixed('pdf broke');
        const my = (u, v) => rpc(u, 'drillrig_my_fixed', '$1', [v]);
        expect([await my(A, '2.132.1'), await my(A, '2.133.0'), await my(A, '2.133.0')]).toEqual([false, true, false]);
        expect([await my(B, '2.134.0'), await my(C, '2.134.0'), await my(null, '2.134.0'), await my(B, 'dev')]).toEqual([true, false, false, false]);
    });
    it('Fixed while the same version still runs, or the whole list cleared: nobody is told it is fixed', async () => {
        await err(A, SAVE, { version: '2.133.0' }); await fixed(SAVE);
        await err(B, SAVE); await fixed('');
        expect([await rpc(A, 'drillrig_my_fixed', '$1', ['2.133.0']), await rpc(B, 'drillrig_my_fixed', '$1', ['2.133.0'])]).toEqual([false, false]);
    });
    it('0076: Fixed keeps the line 30 days; Undo puts it back as it was, quietly, and nobody hears "fixed"', async () => {
        await db.exec(readFileSync(new URL('0076_closed_errors.sql', dir), 'utf8')); // safe to run again
        await err(A, SAVE, { times: 3 }); await err(B, SAVE);
        const before = (await rpc(ADM, 'drillrig_admin_errors'))[0];
        await fixed(SAVE); await db.exec('delete from drillrig.alert_queue');
        const closed = () => rpc(ADM, 'drillrig_admin_errors_closed');
        expect((await closed())[0]).toMatchObject({ message: before.message, people: 2, times: 4, fixed_in: '2.133.0', back: false });
        expect(await rpc(ADM, 'drillrig_admin_errors')).toEqual([]);
        expect(await rpc(ADM, 'drillrig_admin_error_undo', '$1', [before.sig])).toBe(2);
        expect((await rpc(ADM, 'drillrig_admin_errors'))[0]).toEqual(before);
        expect([await closed(), await why(), await rpc(A, 'drillrig_my_fixed', '$1', ['2.133.0'])]).toEqual([[], [], false]);
        expect(await rpc(ADM, 'drillrig_admin_error_undo', '$1', [before.sig])).toBe(0); // tapped twice
    });
    it('0076: it came again after Fixed: Undo joins the two; after 30 days it is gone', async () => {
        await err(A, 'pdf broke', { times: 2 }); await fixed('pdf broke');
        await err(A, 'pdf broke', { version: '2.140.0' });
        const [c] = await rpc(ADM, 'drillrig_admin_errors_closed'); expect(c.back).toBe(true);
        await rpc(ADM, 'drillrig_admin_error_undo', '$1', [c.sig]);
        expect((await rpc(ADM, 'drillrig_admin_errors'))[0]).toMatchObject({ people: 1, times: 3, version: '2.140.0' });
        await fixed('');
        await db.exec(`update drillrig.app_error_closed set closed_at = now() - interval '31 days'`);
        expect(await rpc(ADM, 'drillrig_admin_errors_closed')).toEqual([]);
        expect(await rpc(ADM, 'drillrig_admin_error_undo', '$1', [c.sig])).toBe(0);
        await err(A, 'other'); await fixed('other');
        expect(Number((await rows('select count(*) n from drillrig.app_error_closed'))[0].n)).toBe(1);
    });
    it('0076: only the super admin', async () => {
        for (const [n, a, p] of [['drillrig_admin_errors_closed'], ['drillrig_admin_error_undo', '$1', ['x']]]) await expect(rpc(A, n, a, p)).rejects.toThrow();
    });
    it('9 PM counts the open errors of the day', async () => {
        await err(A, 'one'); await err(B, 'one'); await err(B, 'two');
        const d = (await rows('select drillrig.day_numbers() d'))[0].d;
        expect(d.errors).toBe(2);
        expect(alertMessage('day', d).body).toMatch(/2 app errors\./);
    });
    it('App error switched off: nothing; tables and the inside functions are closed', async () => {
        await rpc(ADM, 'drillrig_admin_alerts', '$1::jsonb', [JSON.stringify({ error: false })]);
        await err(A, SAVE); expect(await why()).toEqual([]);
        await rpc(ADM, 'drillrig_admin_alerts', '$1::jsonb', [JSON.stringify({ error: true })]);
        await db.exec('set role authenticated');
        for (const q of ['select * from drillrig.app_error_had', 'select * from drillrig.app_error_fixed', `select drillrig.error_old('a', 'b')`]) await expect(rows(q)).rejects.toThrow(/permission/);
        await db.exec('reset role');
    });
});
